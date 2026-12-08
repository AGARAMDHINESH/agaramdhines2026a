// ============================================================================
// AGARAM DHINES EDU GAMES — PHASE 3A LIVE HUB EXPRESS ROUTER
// Mounted at `/api/edu-games/live` (works identically in `server.ts` local dev
// AND Vercel Serverless Function `api/edu-games/[[...route]].ts`).
// ============================================================================

import express, { Request, Response } from "express";
import { extractEduGamesAuth } from "../eduGamesRoutes";
import {
  buildSessionReport,
  consumeAndVerifyStreamTicket,
  createLiveSession,
  getGlobalMaxStudents,
  getLiveTransportMode,
  issueSingleUseStreamTicket,
  joinLiveSessionByCode,
  leaveLiveSession,
  listActiveSessionsForUser,
  LiveHubHttpError,
  loadSessionDoc,
  pollSessionEvents,
  recordStudentHeartbeat,
  releaseOfflineSlots,
  submitTier1Answer,
  submitTier2LegacyProgress,
  transitionSessionState,
} from "./liveSessionManager";
import {
  getLiveFirestoreInfo,
  LiveFirestoreNotConfiguredError,
  PreviewIsolationError,
} from "./firebaseAdmin";
import { getLiveStateStore, RedisUnavailableError } from "./redisClient";
import { LIVE_CONSTANTS } from "./liveCapacityScripts";

const liveRouter = express.Router();

function handleLiveError(res: Response, err: unknown) {
  if (err instanceof LiveHubHttpError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      error: err.message,
      ...(err.details || {}),
    });
  }
  if (err instanceof RedisUnavailableError) {
    return res.status(503).json({
      success: false,
      code: err.code,
      error: "நேரடி வகுப்புச் சேவை தற்காலிகமாக கிடைக்கவில்லை (Live capacity store temporarily unavailable).",
      retryable: true,
    });
  }
  if (err instanceof PreviewIsolationError) {
    return res.status(500).json({
      success: false,
      code: err.code,
      error: err.message,
    });
  }
  if (err instanceof LiveFirestoreNotConfiguredError) {
    return res.status(503).json({
      success: false,
      code: err.code,
      error: err.message,
    });
  }
  console.error("[EduGames LiveHub] Unexpected error:", err);
  return res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    error: "Unexpected Live Hub server error.",
  });
}

// ---------------- Capacity & Health Diagnostics ----------------
liveRouter.get("/capacity/status", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const store = getLiveStateStore();
    const globalMax = getGlobalMaxStudents();
    const firestoreInfo = getLiveFirestoreInfo();

    let globalActiveCount = 0;
    let redisOnline = true;
    try {
      const counts = await store.getCapacityCounts(Date.now());
      globalActiveCount = counts.globalActiveCount;
    } catch {
      redisOnline = false;
    }

    return res.json({
      success: true,
      globalActiveCount,
      globalMaxStudents: globalMax,
      availableSlots: Math.max(0, globalMax - globalActiveCount),
      redisMode: store.mode,
      redisOnline,
      firestoreMode: firestoreInfo.mode,
      firestoreProjectId: firestoreInfo.projectId,
      isProductionBlocked: firestoreInfo.isProductionBlocked,
      transportMode: getLiveTransportMode(),
      sseRecycleMs: LIVE_CONSTANTS.SSE_RECYCLE_MS,
      leaseGraceMs: LIVE_CONSTANTS.LEASE_GRACE_MS,
    });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Session Creation (Teacher / Admin) ----------------
liveRouter.post("/sessions/create", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const {
      gameId,
      inlineGame,
      durationSec,
      maxParticipants,
      visibility,
      targetSchoolId,
      tier2WarningAcknowledged,
    } = req.body || {};

    const result = await createLiveSession({
      auth,
      gameId,
      inlineGame,
      durationSec,
      maxParticipants,
      visibility,
      targetSchoolId,
      tier2WarningAcknowledged: Boolean(tier2WarningAcknowledged),
    });

    return res.status(201).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Student Join by 6-Digit Code ----------------
liveRouter.post("/join-by-code", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const { sessionCode } = req.body || {};
    const result = await joinLiveSessionByCode({
      auth,
      sessionCode: String(sessionCode || ""),
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Single-Use 30s HMAC Stream Ticket ----------------
liveRouter.post("/stream-ticket", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const { sessionId } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, error: "sessionId is required" });
    }

    const result = await issueSingleUseStreamTicket({
      auth,
      sessionId: String(sessionId),
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Active Session Discovery ----------------
liveRouter.get("/student/active", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });
    const sessions = await listActiveSessionsForUser(auth);
    return res.json({ success: true, sessions });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

liveRouter.get("/host/active", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth || (auth.role !== "teacher" && auth.role !== "admin")) {
      return res.status(403).json({ success: false, error: "Teacher or Admin access required." });
    }
    const sessions = await listActiveSessionsForUser(auth);
    return res.json({ success: true, sessions });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Short-Cycle SSE Stream (225s Recycle + Last-Event-ID Recovery) ----------------
liveRouter.get("/:sessionId/stream", async (req: Request, res: Response) => {
  try {
    const sessionId = String(req.params.sessionId || "");
    const ticket = String(req.query.ticket || "");
    const ticketData = await consumeAndVerifyStreamTicket(ticket, sessionId);

    const headerLastId = Number(req.headers["last-event-id"]);
    const querySince = Number(req.query.since);
    let cursorId = Number.isFinite(headerLastId) && headerLastId > 0
      ? headerLastId
      : Number.isFinite(querySince) && querySince > 0
      ? querySince
      : 0;

    // Optional shorter test recycle override (ONLY in non-production / non-Vercel tests)
    const testRecycleMsRaw = Number(req.query.testRecycleMs);
    const recycleMs =
      !process.env.VERCEL_ENV &&
      process.env.NODE_ENV !== "production" &&
      Number.isFinite(testRecycleMsRaw) &&
      testRecycleMsRaw >= 150 &&
      testRecycleMsRaw <= LIVE_CONSTANTS.SSE_RECYCLE_MS
        ? Math.floor(testRecycleMsRaw)
        : LIVE_CONSTANTS.SSE_RECYCLE_MS;

    const session = await loadSessionDoc(sessionId);
    if (!session) {
      return res.status(404).json({ success: false, error: "Live session not found." });
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const writeEvent = (id: number | null, eventName: string, data: Record<string, unknown>) => {
      if (res.writableEnded) return;
      if (id !== null) res.write(`id: ${id}\n`);
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Initial sync frame
    writeEvent(cursorId, "stream:connected", {
      sessionId,
      role: ticketData.role,
      status: session.status,
      serverNowMs: Date.now(),
      recycleAfterMs: recycleMs,
    });

    const store = getLiveStateStore();

    const flushPendingEvents = async () => {
      if (res.writableEnded) return;
      try {
        const events = await store.getEventsSince(sessionId, cursorId);
        for (const ev of events) {
          cursorId = ev.id;
          // Privacy filter: students do NOT receive other students' granular names on delta
          if (ticketData.role === "student" && ev.type === "leaderboard:delta") {
            const p = ev.payload || {};
            if (p.studentId === ticketData.userId) {
              writeEvent(ev.id, ev.type, p);
            } else {
              writeEvent(ev.id, "leaderboard:tick", {
                totalParticipants: p.totalParticipants,
                ts: ev.ts,
              });
            }
          } else {
            writeEvent(ev.id, ev.type, ev.payload);
          }
        }
      } catch {
        // Redis temporarily unavailable; instruct client to switch to polling fallback
        writeEvent(cursorId, "stream:fallback_poll", {
          reason: "REDIS_UNAVAILABLE",
          lastEventId: cursorId,
        });
      }
    };

    // Immediately replay missed events since Last-Event-ID / ?since=
    await flushPendingEvents();

    const pollTimer = setInterval(() => {
      void flushPendingEvents();
    }, 800);

    const keepaliveTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(`:keepalive ${Date.now()}\n\n`);
      }
    }, LIVE_CONSTANTS.SSE_KEEPALIVE_MS);

    const cleanup = () => {
      clearInterval(pollTimer);
      clearInterval(keepaliveTimer);
      clearTimeout(recycleTimer);
    };

    const recycleTimer = setTimeout(() => {
      cleanup();
      writeEvent(cursorId, "stream:recycle", {
        reason: "SERVERLESS_SAFE_RECYCLE",
        lastEventId: cursorId,
        serverNowMs: Date.now(),
      });
      if (!res.writableEnded) res.end();
    }, recycleMs);

    req.on("close", cleanup);
    return;
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Polling Fallback (GET /:sessionId/events?since=) ----------------
liveRouter.get("/:sessionId/events", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const sinceRaw = Number(req.query.since);
    const sinceId = Number.isFinite(sinceRaw) && sinceRaw > 0 ? Math.floor(sinceRaw) : 0;

    const result = await pollSessionEvents({
      auth,
      sessionId: String(req.params.sessionId || ""),
      sinceId,
    });

    if (result.events.length === 0 && req.query.allow204 !== "false") {
      res.setHeader("X-Live-Last-Event-Id", String(result.lastEventId));
      res.setHeader("X-Live-Session-Status", result.sessionStatus);
      return res.status(204).end();
    }

    // Privacy filter for students
    const filteredEvents =
      auth.role === "student"
        ? result.events.map((ev) => {
            if (ev.type === "leaderboard:delta" && ev.payload?.studentId !== auth.id) {
              return {
                id: ev.id,
                type: "leaderboard:tick",
                ts: ev.ts,
                payload: { totalParticipants: ev.payload?.totalParticipants },
              };
            }
            return ev;
          })
        : result.events;

    return res.json({
      success: true,
      events: filteredEvents,
      lastEventId: result.lastEventId,
      sessionStatus: result.sessionStatus,
      serverNowMs: result.serverNowMs,
      redisOnline: result.redisOnline,
    });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Student Heartbeat & Leave ----------------
liveRouter.post("/:sessionId/heartbeat", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const result = await recordStudentHeartbeat({
      auth,
      sessionId: String(req.params.sessionId || ""),
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

liveRouter.post("/:sessionId/leave", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const result = await leaveLiveSession({
      auth,
      sessionId: String(req.params.sessionId || ""),
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Tier 1 Server-Authoritative Answer (Mode C) ----------------
liveRouter.post("/:sessionId/answer", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const { qIdx, selectedIndex, submittedText, submissionId, clientResponseTimeMs } =
      req.body || {};

    const result = await submitTier1Answer({
      auth,
      sessionId: String(req.params.sessionId || ""),
      qIdx,
      selectedIndex,
      submittedText,
      submissionId,
      clientResponseTimeMs,
    });
    return res.json(result);
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Tier 2 Bounded Legacy Progress (6 Original Engines) ----------------
liveRouter.post("/:sessionId/progress-legacy", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const { score, correctAnswers, incorrectAnswers, progressPct, completed } =
      req.body || {};

    const result = await submitTier2LegacyProgress({
      auth,
      sessionId: String(req.params.sessionId || ""),
      score,
      correctAnswers,
      incorrectAnswers,
      progressPct,
      completed: Boolean(completed),
    });
    return res.json(result);
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Teacher / Admin Controls ----------------
for (const action of ["start", "pause", "resume", "end"] as const) {
  liveRouter.post(`/:sessionId/${action}`, async (req: Request, res: Response) => {
    try {
      const auth = extractEduGamesAuth(req);
      if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

      const result = await transitionSessionState({
        auth,
        sessionId: String(req.params.sessionId || ""),
        action,
      });
      return res.json({ success: true, ...result });
    } catch (err) {
      return handleLiveError(res, err);
    }
  });
}

liveRouter.post("/:sessionId/release-offline", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const result = await releaseOfflineSlots({
      auth,
      sessionId: String(req.params.sessionId || ""),
      inactiveSeconds: req.body?.inactiveSeconds,
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return handleLiveError(res, err);
  }
});

// ---------------- Host Performance Report ----------------
liveRouter.get("/:sessionId/report", async (req: Request, res: Response) => {
  try {
    const auth = extractEduGamesAuth(req);
    if (!auth) return res.status(401).json({ success: false, error: "Unauthorized" });

    const result = await buildSessionReport({
      auth,
      sessionId: String(req.params.sessionId || ""),
    });
    return res.json(result);
  } catch (err) {
    return handleLiveError(res, err);
  }
});

export default liveRouter;
