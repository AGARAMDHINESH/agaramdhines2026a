// ============================================================================
// AGARAM DHINES EDU GAMES — PHASE 3A LIVE SESSION MANAGER
// ============================================================================
// Authoritative Server Engine for Real-Time Multiplayer Classroom Hub:
// - Global 100-student atomic cap (Upstash Redis ZSET Lua, fail-closed)
// - 180s reconnection grace lease with 30s heartbeats & duplicate-tab dedup
// - Two-phase answer durability:
//     Redis PENDING_WRITE (15s TTL) -> Firestore docRef.create() -> COMMITTED
//   Never returns `{ durable: true }` before Firestore confirms write.
// - Practice Instant Feedback Mode C:
//     Returns `isCorrect`, `serverAwardedPoints`, `correctIndex`, and
//     `explanation` ONLY AFTER server validation + per-question locking +
//     authoritative Firestore persistence.
// - Redis outage fallback:
//     New joins fail-closed (HTTP 503); already-admitted active students submit
//     answers directly against Firestore `eduGamesLiveAnswerKeys` + atomic
//     `docRef.create()` on `eduGamesLiveAnswers` (0 lost answers, 0 duplicates).
// - Tier 2 Bounded Legacy validation for the 6 preserved original engines.
// ============================================================================

import crypto from "crypto";
import {
  assertNoTestFirestoreFault,
  getLiveFirestore,
  isAlreadyExistsError,
} from "./firebaseAdmin";
import {
  getLiveStateStore,
  LiveStreamEvent,
  RedisUnavailableError,
} from "./redisClient";
import { LIVE_CONSTANTS } from "./liveCapacityScripts";
import {
  compileLiveSanitizedBundle,
  extractServerAnswerKeys,
  getValidationTierForStyle,
  LiveValidationTier,
  normalizeWordAnswer,
  SanitizedLiveBundle,
  ServerAnswerKeySet,
} from "../engines/liveSanitizer";

export const LIVE_COLLECTIONS = {
  games: "eduGames",
  sessions: "eduGamesLiveSessions",
  participants: "eduGamesParticipants",
  answers: "eduGamesLiveAnswers",
  answerKeys: "eduGamesLiveAnswerKeys",
  results: "eduGamesResults",
} as const;

export type LiveSessionStatus = "waiting" | "running" | "paused" | "ended";

export interface LiveAuthUser {
  id: string;
  role: "teacher" | "student" | "admin";
  username: string;
  name: string;
  schoolId?: string;
  schoolCode?: string;
  schoolName?: string;
  grade?: string;
}

export interface LiveSessionDoc {
  id: string;
  sessionCode: string;
  gameId: string;
  gameCode: string;
  gameTitle: string;
  gameStyle: string;
  grade: string;
  visibility: "PUBLIC" | "SCHOOL";
  schoolId: string;
  schoolName: string;
  hostId: string;
  hostRole: "teacher" | "admin";
  hostName: string;
  status: LiveSessionStatus;
  validationTier: LiveValidationTier;
  practiceOnlyWatermark: string;
  tier2WarningAcknowledged: boolean;
  totalQuestions: number;
  durationSec: number;
  maxParticipants: number;
  createdAt: string;
  startedAt: string;
  startedAtMs: number;
  pausedAtMs: number;
  totalPausedMs: number;
  endsAt: string;
  endsAtMs: number;
  endedAt: string;
  updatedAt: string;
  phase3aHub: true;
}

export interface LiveParticipantDoc {
  id: string;
  sessionId: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  grade: string;
  status: "waiting" | "playing" | "completed" | "left";
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  answeredCount: number;
  streak: number;
  progressPct: number;
  timeTakenSec: number;
  rank: number;
  joinedAt: string;
  joinedAtMs: number;
  lastHeartbeatAtMs: number;
  lastAnswerAtMs: number;
  completedAt: string;
  updatedAt: string;
  suspiciousFlags?: string[];
}

export interface LiveAnswerRecordDoc {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  qIdx: number;
  selectedIndex: number | null;
  submittedText: string;
  isCorrect: boolean;
  serverAwardedPoints: number;
  correctIndex: number;
  correctAnswerText: string;
  explanation: string;
  submissionId: string;
  responseTimeMs: number;
  validatedAt: string;
  validatedAtMs: number;
  durable: true;
}

export class LiveHubHttpError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "LiveHubHttpError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

// ============================================================================
// HMAC-SHA256 STREAM TICKET SECRET (Server-Only, Never Hardcoded / Never Gemini Key)
// ============================================================================
let ephemeralHmacSecret: string | null = null;

function getHmacSecret(): string {
  const configured = (
    process.env.EDU_GAMES_HMAC_SECRET ||
    process.env.EDU_GAMES_SECRET ||
    ""
  ).trim();
  if (configured) return configured;

  if (process.env.VERCEL_ENV === "production") {
    throw new LiveHubHttpError(
      503,
      "HMAC_SECRET_MISSING",
      "Server HMAC secret is not configured for Live Hub stream tickets."
    );
  }
  if (!ephemeralHmacSecret) {
    ephemeralHmacSecret = crypto.randomBytes(32).toString("hex");
  }
  return ephemeralHmacSecret;
}

export function getGlobalMaxStudents(): number {
  const parsed = Number(process.env.LIVE_GLOBAL_MAX_STUDENTS);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
    return Math.floor(parsed);
  }
  return LIVE_CONSTANTS.DEFAULT_GLOBAL_MAX_STUDENTS;
}

export function getLiveTransportMode(): "sse" | "poll" {
  return process.env.LIVE_TRANSPORT_MODE === "poll" ? "poll" : "sse";
}

// ============================================================================
// DETERMINISTIC RANKING
// ============================================================================
export function rankLiveParticipants(
  participants: LiveParticipantDoc[]
): LiveParticipantDoc[] {
  const sorted = [...participants].sort((a, b) => {
    const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
    if (scoreDiff !== 0) return scoreDiff;

    const corrDiff = (Number(b.correctAnswers) || 0) - (Number(a.correctAnswers) || 0);
    if (corrDiff !== 0) return corrDiff;

    const aTime = Number(a.timeTakenSec) > 0 ? Number(a.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    const bTime = Number(b.timeTakenSec) > 0 ? Number(b.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) return aTime - bTime;

    return (a.joinedAtMs || 0) - (b.joinedAtMs || 0);
  });

  return sorted.map((p, idx) => ({
    ...p,
    rank: idx + 1,
  }));
}

function assertHostAccess(session: LiveSessionDoc, auth: LiveAuthUser): void {
  if (auth.role === "admin") return;
  if (auth.role === "teacher") {
    if (session.hostId === auth.id) return;
    if (session.schoolId && auth.schoolId && session.schoolId === auth.schoolId) return;
  }
  throw new LiveHubHttpError(
    403,
    "HOST_ACCESS_DENIED",
    "இந்த நேரடி வகுப்பைக் கட்டுப்படுத்த ஆசிரியர்/நிர்வாகி அனுமதி தேவை (Host teacher or admin access required)."
  );
}

function assertStudentSchoolAccess(session: LiveSessionDoc, auth: LiveAuthUser): void {
  if (session.visibility === "SCHOOL" && session.schoolId && session.schoolId !== auth.schoolId) {
    throw new LiveHubHttpError(
      403,
      "SCHOOL_ISOLATION_DENIED",
      "மற்ற பாடசாலையின் தனிப்பட்ட நேரடி அமர்வில் இணைய முடியாது (Private school session access denied)."
    );
  }
}

// ============================================================================
// FIRESTORE + REDIS HYDRATION HELPERS
// ============================================================================
export async function loadSessionDoc(sessionId: string): Promise<LiveSessionDoc | null> {
  const db = getLiveFirestore();
  const snap = await db.collection(LIVE_COLLECTIONS.sessions).doc(sessionId).get();
  if (!snap.exists) return null;
  return snap.data() as LiveSessionDoc;
}

export async function loadAnswerKeys(sessionId: string): Promise<ServerAnswerKeySet | null> {
  const store = getLiveStateStore();
  // Try fast Redis cache first (best-effort)
  try {
    const cached = await store.getAnswerKeys(sessionId);
    if (cached && Array.isArray((cached as unknown as ServerAnswerKeySet).items)) {
      return cached as unknown as ServerAnswerKeySet;
    }
  } catch {
    // Redis outage fallback: load directly from authoritative Firestore
  }

  const db = getLiveFirestore();
  const snap = await db.collection(LIVE_COLLECTIONS.answerKeys).doc(sessionId).get();
  if (!snap.exists) return null;
  const keys = snap.data() as ServerAnswerKeySet;

  // Warm Redis cache best-effort
  try {
    await store.setAnswerKeys(sessionId, keys as unknown as Record<string, unknown>);
  } catch {
    // Ignore if Redis is offline
  }
  return keys;
}

async function loadSessionParticipants(sessionId: string): Promise<LiveParticipantDoc[]> {
  const db = getLiveFirestore();
  const snap = await db
    .collection(LIVE_COLLECTIONS.participants)
    .where("sessionId", "==", sessionId)
    .get();
  return snap.docs.map((d) => d.data() as LiveParticipantDoc);
}

async function generateCollisionFreeJoinCode(): Promise<string> {
  const store = getLiveStateStore();
  const db = getLiveFirestore();

  for (let attempt = 0; attempt < 40; attempt++) {
    const code = String(crypto.randomInt(100000, 999999));
    // Check Redis first
    const existingRedis = await store.getSessionIdByCode(code);
    if (existingRedis) continue;

    // Check Firestore for active/waiting/paused collision
    const snap = await db
      .collection(LIVE_COLLECTIONS.sessions)
      .where("sessionCode", "==", code)
      .where("status", "in", ["waiting", "running", "paused"])
      .limit(1)
      .get();
    if (snap.empty) return code;
  }

  throw new LiveHubHttpError(
    503,
    "JOIN_CODE_GENERATION_FAILED",
    "Unable to allocate unique 6-digit join code. Please retry."
  );
}

// ============================================================================
// 1. TEACHER / ADMIN: CREATE LIVE SESSION (WAITING ROOM + SERVER ANSWER KEYS)
// ============================================================================
export async function createLiveSession(params: {
  auth: LiveAuthUser;
  gameId?: string;
  inlineGame?: Record<string, any>;
  durationSec?: number;
  maxParticipants?: number;
  visibility?: "PUBLIC" | "SCHOOL";
  targetSchoolId?: string;
  tier2WarningAcknowledged?: boolean;
}): Promise<{ session: LiveSessionDoc; answerKeyCount: number }> {
  const { auth } = params;
  if (auth.role !== "admin" && auth.role !== "teacher") {
    throw new LiveHubHttpError(
      403,
      "ROLE_FORBIDDEN",
      "ஆசிரியர் அல்லது நிர்வாகி மட்டுமே நேரடி வகுப்பைத் தொடங்க முடியும் (Only Admin or Teachers can create live sessions)."
    );
  }

  const store = getLiveStateStore();
  // Ensure Redis is online before creating a new session (fail-closed)
  await store.getCapacityCounts(Date.now());

  const db = getLiveFirestore();
  let game: Record<string, any> | null = null;
  if (params.gameId) {
    const snap = await db.collection(LIVE_COLLECTIONS.games).doc(String(params.gameId)).get();
    if (snap.exists) {
      game = snap.data() as Record<string, any>;
    }
  }
  if (!game && params.inlineGame && typeof params.inlineGame === "object") {
    game = params.inlineGame;
  }
  if (!game) {
    throw new LiveHubHttpError(404, "GAME_NOT_FOUND", "தேர்ந்தெடுக்கப்பட்ட விளையாட்டு கிடைக்கவில்லை (Game not found).");
  }

  if (auth.role === "teacher" && game.schoolId && game.schoolId !== auth.schoolId) {
    throw new LiveHubHttpError(
      403,
      "GAME_OWNERSHIP_DENIED",
      "உங்கள் பாடசாலையின் விளையாட்டுகளுக்கு மட்டுமே நேரடி அமர்வு தொடங்க முடியும்."
    );
  }

  const gameStyle = String(game.gameStyle || game.gameData?.gameStyle || "car_race");
  const validationTier = getValidationTierForStyle(gameStyle);

  if (validationTier === "bounded_legacy" && !params.tier2WarningAcknowledged) {
    throw new LiveHubHttpError(
      400,
      "TIER2_ACK_REQUIRED",
      "Classic legacy engines run in bounded practice mode. Teacher must explicitly set tier2WarningAcknowledged: true to host this engine live."
    );
  }

  const answerKeySet = extractServerAnswerKeys(game);
  if (validationTier === "server_authoritative" && answerKeySet.totalQuestions === 0) {
    throw new LiveHubHttpError(
      400,
      "GAME_HAS_NO_ITEMS",
      "This game does not contain structured questions required for server-authoritative live mode."
    );
  }

  const globalCap = getGlobalMaxStudents();
  const resolvedDuration = Math.max(
    30,
    Math.min(3600, Number(params.durationSec) || Number(game.durationSec) || 300)
  );
  const resolvedMax = Math.max(
    2,
    Math.min(globalCap, Number(params.maxParticipants) || 50)
  );

  let sessionVisibility: "PUBLIC" | "SCHOOL" = "SCHOOL";
  let sessionSchoolId = auth.schoolId || "";
  let sessionSchoolName = auth.schoolName || "";

  if (auth.role === "admin") {
    if (params.visibility === "SCHOOL" && params.targetSchoolId) {
      sessionVisibility = "SCHOOL";
      sessionSchoolId = String(params.targetSchoolId);
      sessionSchoolName = String(game.schoolName || sessionSchoolId);
    } else {
      sessionVisibility = "PUBLIC";
      sessionSchoolId = "";
      sessionSchoolName = "All Free Schools (Public Live)";
    }
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const sessionId = `edu_live3_${nowMs}_${crypto.randomBytes(4).toString("hex")}`;
  const sessionCode = await generateCollisionFreeJoinCode();

  const sessionDoc: LiveSessionDoc = {
    id: sessionId,
    sessionCode,
    gameId: String(game.id || `inline_${sessionId}`),
    gameCode: String(game.gameCode || ""),
    gameTitle: String(game.title || "EDU Live Game"),
    gameStyle,
    grade: String(game.grade || "General"),
    visibility: sessionVisibility,
    schoolId: sessionSchoolId,
    schoolName: sessionSchoolName,
    hostId: auth.id,
    hostRole: auth.role,
    hostName: auth.name,
    status: "waiting",
    validationTier,
    practiceOnlyWatermark:
      validationTier === "bounded_legacy" ? "CLASSIC BOUNDED (PRACTICE ONLY)" : "",
    tier2WarningAcknowledged: Boolean(params.tier2WarningAcknowledged),
    totalQuestions: answerKeySet.totalQuestions,
    durationSec: resolvedDuration,
    maxParticipants: resolvedMax,
    createdAt: nowIso,
    startedAt: "",
    startedAtMs: 0,
    pausedAtMs: 0,
    totalPausedMs: 0,
    endsAt: "",
    endsAtMs: 0,
    endedAt: "",
    updatedAt: nowIso,
    phase3aHub: true,
  };

  // Write session + server-only answer keys atomically to isolated Firestore
  const batch = db.batch();
  batch.set(db.collection(LIVE_COLLECTIONS.sessions).doc(sessionId), sessionDoc);
  batch.set(db.collection(LIVE_COLLECTIONS.answerKeys).doc(sessionId), {
    ...answerKeySet,
    sessionId,
    createdAt: nowIso,
  });
  // Store lightweight game snapshot inside server-only answerKeys if inlineGame was provided
  if (!params.gameId && params.inlineGame) {
    batch.set(
      db.collection(LIVE_COLLECTIONS.games).doc(sessionDoc.gameId),
      { ...game, id: sessionDoc.gameId, status: game.status || "draft" },
      { merge: true }
    );
  }
  await batch.commit();

  // Populate shared Redis cache
  await Promise.all([
    store.setSessionMeta(sessionId, sessionDoc as unknown as Record<string, unknown>),
    store.setCodeMapping(sessionCode, sessionId),
    store.setAnswerKeys(sessionId, answerKeySet as unknown as Record<string, unknown>),
    store.appendEvent(sessionId, "session:created", {
      sessionId,
      sessionCode,
      status: "waiting",
      validationTier,
      totalQuestions: answerKeySet.totalQuestions,
    }),
  ]);

  return { session: sessionDoc, answerKeyCount: answerKeySet.totalQuestions };
}

// ============================================================================
// 2. STUDENT: JOIN BY 6-DIGIT CODE (ATOMIC GLOBAL 100-STUDENT CAP + SANITIZED BUNDLE)
// ============================================================================
export async function joinLiveSessionByCode(params: {
  auth: LiveAuthUser;
  sessionCode: string;
}): Promise<{
  session: LiveSessionDoc;
  participant: LiveParticipantDoc;
  admitStatus: "ADMITTED" | "RECONNECTED";
  globalActiveCount: number;
  globalMaxStudents: number;
  sessionActiveCount: number;
  leaseExpiresAtMs: number;
  transportMode: "sse" | "poll";
  sanitizedBundle: SanitizedLiveBundle;
  alreadyAnsweredQuestions: number[];
}> {
  const { auth } = params;
  if (auth.role !== "student") {
    throw new LiveHubHttpError(
      403,
      "STUDENT_ROLE_REQUIRED",
      "மாணவர் கணக்கில் உள்நுழைந்து மட்டுமே நேரடி விளையாட்டில் இணைய முடியும் (Student login required)."
    );
  }

  const cleanCode = String(params.sessionCode || "").replace(/\D/g, "").slice(0, 6);
  if (cleanCode.length !== 6) {
    throw new LiveHubHttpError(
      400,
      "INVALID_JOIN_CODE",
      "6 இலக்க இணைப்புக் குறியீட்டைச் சரியாக உள்ளிடவும் (Enter a valid 6-digit join code)."
    );
  }

  const store = getLiveStateStore();
  // FAIL-CLOSED: If Redis is unreachable, new joins MUST fail with HTTP 503.
  let sessionId = await store.getSessionIdByCode(cleanCode);
  const db = getLiveFirestore();

  if (!sessionId) {
    // Hydrate lookup from Firestore if Redis restarted
    const snap = await db
      .collection(LIVE_COLLECTIONS.sessions)
      .where("sessionCode", "==", cleanCode)
      .where("status", "in", ["waiting", "running", "paused"])
      .limit(1)
      .get();
    if (!snap.empty) {
      sessionId = snap.docs[0].id;
      await store.setCodeMapping(cleanCode, sessionId);
    }
  }

  if (!sessionId) {
    throw new LiveHubHttpError(
      404,
      "SESSION_NOT_FOUND",
      "இந்த 6 இலக்கக் குறியீட்டிற்குச் செயலில் உள்ள நேரடி வகுப்பு இல்லை (Live session code not found)."
    );
  }

  const session = await loadSessionDoc(sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }

  if (session.status === "ended") {
    throw new LiveHubHttpError(
      400,
      "SESSION_ENDED",
      "இந்த நேரடி விளையாட்டு முடிவடைந்துவிட்டது (Live session has already ended)."
    );
  }

  assertStudentSchoolAccess(session, auth);

  const nowMs = Date.now();
  const globalMax = getGlobalMaxStudents();
  const admit = await store.admitStudent({
    sessionId: session.id,
    studentId: auth.id,
    nowMs,
    globalMax,
    sessionMax: session.maxParticipants,
  });

  if (admit.status === "GLOBAL_CAPACITY_FULL") {
    throw new LiveHubHttpError(
      429,
      "GLOBAL_CAPACITY_FULL",
      `இப்போது அதிகபட்ச ${globalMax} நேரடி மாணவர்கள் இணைந்துள்ளனர். சிறிது நேரத்தில் மீண்டும் முயற்சிக்கவும். (Live Hub is currently at full capacity: ${globalMax}/${globalMax} active students. Please try again shortly.)`,
      {
        globalActiveCount: admit.globalActiveCount,
        globalMaxStudents: globalMax,
      }
    );
  }

  if (admit.status === "SESSION_FULL") {
    throw new LiveHubHttpError(
      429,
      "SESSION_FULL",
      `இந்த வகுப்பின் அதிகபட்ச மாணவர் எண்ணிக்கை (${session.maxParticipants}) நிரம்பிவிட்டது (Session capacity full).`,
      {
        sessionActiveCount: admit.sessionActiveCount,
        maxParticipants: session.maxParticipants,
      }
    );
  }

  const participantId = `${session.id}_${auth.id}`;
  const partRef = db.collection(LIVE_COLLECTIONS.participants).doc(participantId);
  const existingPartSnap = await partRef.get();
  const nowIso = new Date(nowMs).toISOString();

  let participant: LiveParticipantDoc;
  if (existingPartSnap.exists) {
    const prev = existingPartSnap.data() as LiveParticipantDoc;
    participant = {
      ...prev,
      status:
        prev.status === "completed"
          ? "completed"
          : session.status === "running"
          ? "playing"
          : "waiting",
      lastHeartbeatAtMs: nowMs,
      updatedAt: nowIso,
    };
    await partRef.set(participant, { merge: true });
  } else {
    participant = {
      id: participantId,
      sessionId: session.id,
      schoolId: auth.schoolId || "",
      studentId: auth.id,
      studentName: auth.name,
      grade: auth.grade || session.grade || "General",
      status: session.status === "running" ? "playing" : "waiting",
      score: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      answeredCount: 0,
      streak: 0,
      progressPct: 0,
      timeTakenSec: 0,
      rank: admit.sessionActiveCount,
      joinedAt: nowIso,
      joinedAtMs: nowMs,
      lastHeartbeatAtMs: nowMs,
      lastAnswerAtMs: 0,
      completedAt: "",
      updatedAt: nowIso,
      suspiciousFlags: [],
    };
    await partRef.set(participant);
  }

  // Load game and compile strictly sanitized bundle (ZERO answer keys for Tier 1)
  const gameSnap = await db.collection(LIVE_COLLECTIONS.games).doc(session.gameId).get();
  const gameDoc = gameSnap.exists ? (gameSnap.data() as Record<string, any>) : null;
  const sanitizedBundle = compileLiveSanitizedBundle(
    gameDoc || { id: session.gameId, title: session.gameTitle, gameStyle: session.gameStyle, grade: session.grade },
    session.id
  );

  // Fetch student's already-committed question indices for seamless reconnection
  const ansSnap = await db
    .collection(LIVE_COLLECTIONS.answers)
    .where("sessionId", "==", session.id)
    .where("studentId", "==", auth.id)
    .get();
  const alreadyAnsweredQuestions = ansSnap.docs
    .map((d) => Number(d.data()?.qIdx))
    .filter((n) => Number.isInteger(n))
    .sort((a, b) => a - b);

  // Broadcast join event for teacher waiting room / live monitor
  await store.appendEvent(session.id, "participant:joined", {
    studentId: auth.id,
    studentName: auth.name,
    admitStatus: admit.status,
    sessionActiveCount: admit.sessionActiveCount,
    globalActiveCount: admit.globalActiveCount,
  });

  return {
    session,
    participant,
    admitStatus: admit.status,
    globalActiveCount: admit.globalActiveCount,
    globalMaxStudents: globalMax,
    sessionActiveCount: admit.sessionActiveCount,
    leaseExpiresAtMs: admit.leaseExpiresAtMs,
    transportMode: getLiveTransportMode(),
    sanitizedBundle,
    alreadyAnsweredQuestions,
  };
}

// ============================================================================
// 3. SINGLE-USE 30s HMAC-SHA256 STREAM TICKETS (FOR SSE)
// ============================================================================
export interface StreamTicketPayload {
  tid: string;
  sessionId: string;
  userId: string;
  role: "teacher" | "student" | "admin";
  schoolId: string;
  exp: number;
}

export async function issueSingleUseStreamTicket(params: {
  auth: LiveAuthUser;
  sessionId: string;
}): Promise<{ ticket: string; expiresAtMs: number; recycleAfterMs: number; transportMode: "sse" | "poll" }> {
  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }

  if (params.auth.role === "student") {
    assertStudentSchoolAccess(session, params.auth);
    const db = getLiveFirestore();
    const partSnap = await db
      .collection(LIVE_COLLECTIONS.participants)
      .doc(`${session.id}_${params.auth.id}`)
      .get();
    if (!partSnap.exists) {
      throw new LiveHubHttpError(
        403,
        "NOT_JOINED_SESSION",
        "Join the live session before requesting a stream ticket."
      );
    }
  } else {
    assertHostAccess(session, params.auth);
  }

  const tid = crypto.randomBytes(16).toString("hex");
  const expiresAtMs = Date.now() + LIVE_CONSTANTS.STREAM_TICKET_TTL_SEC * 1000;
  const payload: StreamTicketPayload = {
    tid,
    sessionId: session.id,
    userId: params.auth.id,
    role: params.auth.role,
    schoolId: params.auth.schoolId || "",
    exp: expiresAtMs,
  };

  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getHmacSecret())
    .update(body)
    .digest("base64url");
  const ticket = `${body}.${sig}`;

  const store = getLiveStateStore();
  await store.issueStreamTicket(
    tid,
    JSON.stringify(payload),
    LIVE_CONSTANTS.STREAM_TICKET_TTL_SEC
  );

  return {
    ticket,
    expiresAtMs,
    recycleAfterMs: LIVE_CONSTANTS.SSE_RECYCLE_MS,
    transportMode: getLiveTransportMode(),
  };
}

export async function consumeAndVerifyStreamTicket(
  ticket: string,
  expectedSessionId: string
): Promise<StreamTicketPayload> {
  if (!ticket || !ticket.includes(".")) {
    throw new LiveHubHttpError(401, "INVALID_STREAM_TICKET", "Missing or malformed stream ticket.");
  }

  const [body, sig] = ticket.split(".");
  if (!body || !sig) {
    throw new LiveHubHttpError(401, "INVALID_STREAM_TICKET", "Malformed stream ticket.");
  }

  const expectedSig = crypto
    .createHmac("sha256", getHmacSecret())
    .update(body)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new LiveHubHttpError(401, "INVALID_TICKET_SIGNATURE", "Invalid stream ticket signature.");
  }

  let parsed: StreamTicketPayload;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    throw new LiveHubHttpError(401, "INVALID_STREAM_TICKET", "Unable to parse stream ticket.");
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    throw new LiveHubHttpError(401, "STREAM_TICKET_EXPIRED", "Stream ticket has expired.");
  }

  if (parsed.sessionId !== expectedSessionId) {
    throw new LiveHubHttpError(403, "STREAM_TICKET_SESSION_MISMATCH", "Stream ticket does not match session.");
  }

  // Atomic single-use consumption in Redis (prevents replay!)
  const store = getLiveStateStore();
  const storedRaw = await store.consumeStreamTicket(parsed.tid);
  if (!storedRaw) {
    throw new LiveHubHttpError(
      401,
      "STREAM_TICKET_ALREADY_USED",
      "Stream ticket has already been consumed or expired."
    );
  }

  return parsed;
}

// ============================================================================
// 4. HEARTBEAT (180s GRACE LEASE) & VOLUNTARY LEAVE
// ============================================================================
export async function recordStudentHeartbeat(params: {
  auth: LiveAuthUser;
  sessionId: string;
}): Promise<{
  status: string;
  leaseExpiresAtMs: number;
  globalActiveCount: number;
  sessionActiveCount: number;
  sessionStatus: LiveSessionStatus;
}> {
  if (params.auth.role !== "student") {
    throw new LiveHubHttpError(403, "STUDENT_ROLE_REQUIRED", "Student role required.");
  }

  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertStudentSchoolAccess(session, params.auth);

  if (session.status === "ended") {
    return {
      status: "SESSION_ENDED",
      leaseExpiresAtMs: 0,
      globalActiveCount: 0,
      sessionActiveCount: 0,
      sessionStatus: "ended",
    };
  }

  const nowMs = Date.now();
  const store = getLiveStateStore();
  const res = await store.heartbeatStudent({
    sessionId: session.id,
    studentId: params.auth.id,
    nowMs,
    globalMax: getGlobalMaxStudents(),
    sessionMax: session.maxParticipants,
  });

  if (res.status === "GLOBAL_CAPACITY_FULL" || res.status === "SESSION_FULL") {
    throw new LiveHubHttpError(429, res.status, "Live Hub capacity is full.");
  }

  return {
    status: res.status,
    leaseExpiresAtMs: res.leaseExpiresAtMs,
    globalActiveCount: res.globalActiveCount,
    sessionActiveCount: res.sessionActiveCount,
    sessionStatus: session.status,
  };
}

export async function leaveLiveSession(params: {
  auth: LiveAuthUser;
  sessionId: string;
}): Promise<{ released: boolean; globalActiveCount: number; sessionActiveCount: number }> {
  if (params.auth.role !== "student") {
    throw new LiveHubHttpError(403, "STUDENT_ROLE_REQUIRED", "Student role required.");
  }

  const nowMs = Date.now();
  const store = getLiveStateStore();
  let released = 0;
  let globalActiveCount = 0;
  let sessionActiveCount = 0;

  try {
    const res = await store.releaseStudent(params.sessionId, params.auth.id, nowMs);
    released = res.removed;
    globalActiveCount = res.globalActiveCount;
    sessionActiveCount = res.sessionActiveCount;
    await store.appendEvent(params.sessionId, "participant:left", {
      studentId: params.auth.id,
      sessionActiveCount,
    });
  } catch {
    // Still update participant doc in Firestore even if Redis is offline
  }

  const db = getLiveFirestore();
  const partRef = db
    .collection(LIVE_COLLECTIONS.participants)
    .doc(`${params.sessionId}_${params.auth.id}`);
  const snap = await partRef.get();
  if (snap.exists && snap.data()?.status !== "completed") {
    await partRef.set(
      { status: "left", updatedAt: new Date(nowMs).toISOString() },
      { merge: true }
    );
  }

  return {
    released: released > 0,
    globalActiveCount,
    sessionActiveCount,
  };
}

// ============================================================================
// 5. TIER 1 SERVER-AUTHORITATIVE ANSWER SUBMISSION (MODE C + TWO-PHASE DURABILITY)
// ============================================================================
export interface Tier1AnswerResponse {
  success: true;
  durable: true;
  duplicate: boolean;
  redisFallbackMode: boolean;
  qIdx: number;
  isCorrect: boolean;
  serverAwardedPoints: number;
  correctIndex: number;
  correctAnswerText: string;
  explanation: string;
  newScore: number;
  correctAnswers: number;
  incorrectAnswers: number;
  answeredCount: number;
  totalQuestions: number;
  progressPct: number;
  newRank: number;
  totalParticipants: number;
}

export async function submitTier1Answer(params: {
  auth: LiveAuthUser;
  sessionId: string;
  qIdx: number;
  selectedIndex?: number | null;
  submittedText?: string;
  submissionId?: string;
  clientResponseTimeMs?: number;
}): Promise<Tier1AnswerResponse> {
  const { auth, sessionId } = params;
  if (auth.role !== "student") {
    throw new LiveHubHttpError(403, "STUDENT_ROLE_REQUIRED", "Only students can submit answers.");
  }

  const qIdx = Number(params.qIdx);
  if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx > 200) {
    throw new LiveHubHttpError(400, "INVALID_QUESTION_INDEX", "Invalid question index.");
  }

  const session = await loadSessionDoc(sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertStudentSchoolAccess(session, auth);

  if (session.validationTier !== "server_authoritative") {
    throw new LiveHubHttpError(
      400,
      "USE_LEGACY_ENDPOINT",
      "This classic engine session uses /progress-legacy rather than /answer."
    );
  }

  if (session.status !== "running") {
    throw new LiveHubHttpError(
      409,
      `SESSION_${session.status.toUpperCase()}`,
      session.status === "waiting"
        ? "ஆசிரியர் விளையாட்டைத் தொடங்கும் வரை காத்திருக்கவும் (Session has not started yet)."
        : session.status === "paused"
        ? "ஆசிரியர் விளையாட்டைத் தற்காலிகமாக நிறுத்தியுள்ளார் (Session is currently paused)."
        : "நேரடி விளையாட்டு முடிவடைந்துவிட்டது (Session has ended)."
    );
  }

  const db = getLiveFirestore();
  const participantId = `${session.id}_${auth.id}`;
  const partRef = db.collection(LIVE_COLLECTIONS.participants).doc(participantId);
  const partSnap = await partRef.get();
  if (!partSnap.exists) {
    throw new LiveHubHttpError(
      403,
      "NOT_ADMITTED_PARTICIPANT",
      "You must join this live session before submitting answers."
    );
  }

  const answerKeys = await loadAnswerKeys(session.id);
  if (!answerKeys || !answerKeys.items[qIdx]) {
    throw new LiveHubHttpError(400, "QUESTION_KEY_NOT_FOUND", `Question ${qIdx} not found.`);
  }
  const keyItem = answerKeys.items[qIdx];

  const submissionId =
    String(params.submissionId || "").trim() ||
    `sub_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

  const store = getLiveStateStore();
  let redisOnline = true;
  let lockAcquired = false;

  // STEP A: Two-Phase Redis Lock (PENDING_WRITE 15s TTL).
  // If Redis is offline, gracefully continue in Firestore write-through fallback
  // mode for already-admitted students (zero lost answers, zero duplicate points).
  try {
    const lockRes = await store.acquireAnswerLock(
      session.id,
      auth.id,
      qIdx,
      submissionId
    );
    if (lockRes.state === "COMMITTED" && lockRes.existingPayload) {
      const cached = JSON.parse(lockRes.existingPayload) as Tier1AnswerResponse;
      return { ...cached, duplicate: true };
    }
    if (lockRes.state === "IN_FLIGHT") {
      throw new LiveHubHttpError(
        409,
        "ANSWER_IN_FLIGHT",
        "Answer submission for this question is currently processing. Retry briefly if needed.",
        { retryable: true, durable: false }
      );
    }
    lockAcquired = true;
  } catch (err) {
    if (err instanceof LiveHubHttpError) throw err;
    if (err instanceof RedisUnavailableError) {
      redisOnline = false;
    } else {
      redisOnline = false;
    }
  }

  // STEP B: Authoritative Server Validation (MCQ or Word Builder NFC Tamil/English)
  const isWordBuilder = session.gameStyle === "word_builder";
  let isCorrect = false;
  let normalizedSelectedIndex: number | null = null;
  let normalizedSubmittedText = "";

  if (isWordBuilder) {
    normalizedSubmittedText = String(params.submittedText || "").normalize("NFC").trim();
    isCorrect =
      normalizedSubmittedText.length > 0 &&
      normalizeWordAnswer(normalizedSubmittedText) === keyItem.normalizedTargetWord;
  } else {
    const idxNum = Number(params.selectedIndex);
    if (!Number.isInteger(idxNum) || idxNum < 0 || idxNum > 10) {
      if (lockAcquired) {
        await store.rollbackAnswerLock(session.id, auth.id, qIdx, submissionId).catch(() => {});
      }
      throw new LiveHubHttpError(400, "INVALID_SELECTED_INDEX", "Invalid answer option selected.");
    }
    normalizedSelectedIndex = idxNum;
    isCorrect = idxNum === keyItem.correctIndex;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const existingPart = partSnap.data() as LiveParticipantDoc;
  const clampedResponseMs = Math.max(
    250,
    Math.min(60_000, Math.round(Number(params.clientResponseTimeMs) || 5000))
  );

  // Deterministic server-calculated points (100 base + bounded speed/streak bonus up to 150)
  const speedBonus = isCorrect ? Math.max(0, Math.min(30, Math.round((15000 - clampedResponseMs) / 500))) : 0;
  const streakBonus = isCorrect ? Math.min(20, (Number(existingPart.streak) || 0) * 5) : 0;
  const serverAwardedPoints = isCorrect ? 100 + speedBonus + streakBonus : 0;

  // STEP C: Authoritative Write-Through Firestore Atomic `docRef.create()`
  // Deterministic doc ID mathematically guarantees at-most-once scoring even across
  // concurrent serverless invocations, retries, or Redis outages/restarts.
  const answerDocId = `${session.id}_${auth.id}_${qIdx}`;
  const answerRef = db.collection(LIVE_COLLECTIONS.answers).doc(answerDocId);

  const answerRecord: LiveAnswerRecordDoc = {
    id: answerDocId,
    sessionId: session.id,
    studentId: auth.id,
    studentName: auth.name,
    qIdx,
    selectedIndex: normalizedSelectedIndex,
    submittedText: normalizedSubmittedText,
    isCorrect,
    serverAwardedPoints,
    correctIndex: keyItem.correctIndex,
    correctAnswerText: isWordBuilder ? keyItem.targetWord : keyItem.correctOptionText,
    explanation: keyItem.explanation,
    submissionId,
    responseTimeMs: clampedResponseMs,
    validatedAt: nowIso,
    validatedAtMs: nowMs,
    durable: true,
  };

  let alreadyExistedInFirestore = false;
  let persistedAnswer: LiveAnswerRecordDoc = answerRecord;

  try {
    assertNoTestFirestoreFault("createAnswer", `${LIVE_COLLECTIONS.answers}/${answerDocId}`);
    await answerRef.create(answerRecord);
  } catch (err) {
    if (isAlreadyExistsError(err)) {
      alreadyExistedInFirestore = true;
      const existingSnap = await answerRef.get();
      if (existingSnap.exists) {
        persistedAnswer = existingSnap.data() as LiveAnswerRecordDoc;
      }
    } else {
      // CRITICAL DURABILITY RULE: Roll back Redis PENDING_WRITE lock immediately
      // and NEVER emit `{ durable: true }` on Firestore failure!
      if (lockAcquired) {
        await store.rollbackAnswerLock(session.id, auth.id, qIdx, submissionId).catch(() => {});
      }
      throw new LiveHubHttpError(
        503,
        "FIRESTORE_WRITE_FAILED",
        "Answer could not be durably saved right now. Please retry.",
        { durable: false, retryable: true }
      );
    }
  }

  // STEP D: If this was the winning write (not ALREADY_EXISTS), atomically update
  // participant totals in Firestore transaction so scores cannot race!
  let updatedParticipant: LiveParticipantDoc;
  if (!alreadyExistedInFirestore) {
    updatedParticipant = await db.runTransaction(async (tx) => {
      const snap = await tx.get(partRef);
      const cur = (snap.data() as LiveParticipantDoc) || existingPart;
      const newAnswered = (Number(cur.answeredCount) || 0) + 1;
      const newCorrect = (Number(cur.correctAnswers) || 0) + (isCorrect ? 1 : 0);
      const newIncorrect = (Number(cur.incorrectAnswers) || 0) + (isCorrect ? 0 : 1);
      const newScore = (Number(cur.score) || 0) + serverAwardedPoints;
      const newStreak = isCorrect ? (Number(cur.streak) || 0) + 1 : 0;
      const totalQ = Math.max(1, session.totalQuestions);
      const newProgress = Math.min(100, Math.round((newAnswered / totalQ) * 100));
      const effectiveElapsedMs = Math.max(
        1000,
        nowMs - (session.startedAtMs || cur.joinedAtMs || nowMs) - (session.totalPausedMs || 0)
      );
      const completed = newAnswered >= totalQ;

      const next: LiveParticipantDoc = {
        ...cur,
        score: newScore,
        correctAnswers: newCorrect,
        incorrectAnswers: newIncorrect,
        answeredCount: newAnswered,
        streak: newStreak,
        progressPct: newProgress,
        timeTakenSec: Math.max(1, Math.round(effectiveElapsedMs / 1000)),
        status: completed ? "completed" : "playing",
        completedAt: completed ? nowIso : cur.completedAt || "",
        lastAnswerAtMs: nowMs,
        lastHeartbeatAtMs: nowMs,
        updatedAt: nowIso,
      };
      tx.set(partRef, next, { merge: true });
      return next;
    });
  } else {
    const freshSnap = await partRef.get();
    updatedParticipant = (freshSnap.data() as LiveParticipantDoc) || existingPart;
  }

  // Compute authoritative rank from persisted participants
  const allParts = await loadSessionParticipants(session.id);
  const ranked = rankLiveParticipants(allParts);
  const mine = ranked.find((p) => p.id === participantId) || updatedParticipant;

  // Mode C Practice Instant Feedback response — returned ONLY AFTER Firestore confirms!
  const response: Tier1AnswerResponse = {
    success: true,
    durable: true,
    duplicate: alreadyExistedInFirestore,
    redisFallbackMode: !redisOnline,
    qIdx,
    isCorrect: persistedAnswer.isCorrect,
    serverAwardedPoints: persistedAnswer.serverAwardedPoints,
    correctIndex: persistedAnswer.correctIndex,
    correctAnswerText: persistedAnswer.correctAnswerText,
    explanation: persistedAnswer.explanation,
    newScore: mine.score,
    correctAnswers: mine.correctAnswers,
    incorrectAnswers: mine.incorrectAnswers,
    answeredCount: mine.answeredCount,
    totalQuestions: session.totalQuestions,
    progressPct: mine.progressPct,
    newRank: mine.rank || 1,
    totalParticipants: ranked.length,
  };

  // STEP E: Promote Redis lock to COMMITTED & publish leaderboard delta (best-effort)
  if (redisOnline) {
    try {
      await store.commitAnswerLock(session.id, auth.id, qIdx, JSON.stringify(response));
      if (!alreadyExistedInFirestore) {
        await store.appendEvent(session.id, "leaderboard:delta", {
          studentId: auth.id,
          studentName: auth.name,
          score: mine.score,
          correctAnswers: mine.correctAnswers,
          answeredCount: mine.answeredCount,
          progressPct: mine.progressPct,
          rank: mine.rank,
          totalParticipants: ranked.length,
        });
      }
    } catch {
      // Answer is already durably committed in Firestore
    }
  }

  return response;
}

// ============================================================================
// 6. TIER 2 BOUNDED LEGACY PROGRESS (6 ORIGINAL UNTOUCHED ENGINES)
// ============================================================================
export async function submitTier2LegacyProgress(params: {
  auth: LiveAuthUser;
  sessionId: string;
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  progressPct: number;
  completed?: boolean;
}): Promise<{
  success: true;
  durable: true;
  validationTier: "bounded_legacy";
  practiceOnlyWatermark: string;
  participant: LiveParticipantDoc;
  rank: number;
  totalParticipants: number;
  clamped: boolean;
  suspiciousFlags: string[];
}> {
  const { auth, sessionId } = params;
  if (auth.role !== "student") {
    throw new LiveHubHttpError(403, "STUDENT_ROLE_REQUIRED", "Student login required.");
  }

  const session = await loadSessionDoc(sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertStudentSchoolAccess(session, auth);

  if (session.validationTier !== "bounded_legacy") {
    throw new LiveHubHttpError(
      400,
      "USE_TIER1_ANSWER_ENDPOINT",
      "Server-authoritative sessions must submit individual answers via /answer."
    );
  }

  if (session.status !== "running") {
    throw new LiveHubHttpError(
      409,
      `SESSION_${session.status.toUpperCase()}`,
      `Session is currently ${session.status}.`
    );
  }

  const db = getLiveFirestore();
  const participantId = `${session.id}_${auth.id}`;
  const partRef = db.collection(LIVE_COLLECTIONS.participants).doc(participantId);
  const snap = await partRef.get();
  if (!snap.exists) {
    throw new LiveHubHttpError(403, "NOT_ADMITTED_PARTICIPANT", "Join the session first.");
  }

  const existing = snap.data() as LiveParticipantDoc;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const maxQ = Math.max(1, session.totalQuestions || 20);

  const reqCorrect = Math.max(
    Number(existing.correctAnswers) || 0,
    Math.min(maxQ, Math.floor(Number(params.correctAnswers) || 0))
  );
  const reqIncorrect = Math.max(
    Number(existing.incorrectAnswers) || 0,
    Math.min(maxQ, Math.floor(Number(params.incorrectAnswers) || 0))
  );
  const deltaCorrect = Math.max(0, reqCorrect - (Number(existing.correctAnswers) || 0));
  const deltaAnswered =
    deltaCorrect + Math.max(0, reqIncorrect - (Number(existing.incorrectAnswers) || 0));

  const flags = [...(existing.suspiciousFlags || [])];
  let clamped = false;

  // Bounded score delta rule: <= 150 points per newly answered correct question
  const maxAllowedScore = (Number(existing.score) || 0) + deltaCorrect * 150;
  const requestedScore = Math.max(Number(existing.score) || 0, Math.round(Number(params.score) || 0));
  let safeScore = requestedScore;

  if (requestedScore > maxAllowedScore) {
    safeScore = maxAllowedScore;
    clamped = true;
    flags.push(`SCORE_CLAMPED_${requestedScore}_TO_${maxAllowedScore}`);
  }

  // Min interval check (>= 800ms per answered question)
  const prevTs = existing.lastAnswerAtMs || session.startedAtMs || existing.joinedAtMs || 0;
  if (deltaAnswered > 0 && prevTs > 0 && nowMs - prevTs < deltaAnswered * 800) {
    flags.push(`RAPID_PROGRESS_${nowMs - prevTs}MS_FOR_${deltaAnswered}Q`);
  }

  const safeProgress = params.completed
    ? 100
    : Math.max(
        Number(existing.progressPct) || 0,
        Math.min(100, Math.round(Number(params.progressPct) || 0))
      );

  const updated: LiveParticipantDoc = {
    ...existing,
    score: safeScore,
    correctAnswers: reqCorrect,
    incorrectAnswers: reqIncorrect,
    answeredCount: Math.min(maxQ, reqCorrect + reqIncorrect),
    progressPct: safeProgress,
    timeTakenSec: Math.max(
      1,
      Math.round((nowMs - (session.startedAtMs || existing.joinedAtMs || nowMs)) / 1000)
    ),
    status: params.completed ? "completed" : "playing",
    completedAt: params.completed ? nowIso : existing.completedAt || "",
    lastAnswerAtMs: deltaAnswered > 0 ? nowMs : existing.lastAnswerAtMs,
    lastHeartbeatAtMs: nowMs,
    updatedAt: nowIso,
    suspiciousFlags: flags.slice(-20),
  };

  await partRef.set(updated, { merge: true });

  const allParts = await loadSessionParticipants(session.id);
  const ranked = rankLiveParticipants(allParts);
  const mine = ranked.find((p) => p.id === participantId) || updated;

  // Best-effort event publish
  try {
    const store = getLiveStateStore();
    await store.appendEvent(session.id, "leaderboard:delta", {
      studentId: auth.id,
      studentName: auth.name,
      score: mine.score,
      progressPct: mine.progressPct,
      rank: mine.rank,
      validationTier: "bounded_legacy",
    });
  } catch {
    // Ignore if Redis offline
  }

  return {
    success: true,
    durable: true,
    validationTier: "bounded_legacy",
    practiceOnlyWatermark: session.practiceOnlyWatermark || "CLASSIC BOUNDED (PRACTICE ONLY)",
    participant: mine,
    rank: mine.rank || 1,
    totalParticipants: ranked.length,
    clamped,
    suspiciousFlags: updated.suspiciousFlags || [],
  };
}

// ============================================================================
// 7. TEACHER CONTROLS: START / PAUSE / RESUME / END / RELEASE OFFLINE
// ============================================================================
export async function transitionSessionState(params: {
  auth: LiveAuthUser;
  sessionId: string;
  action: "start" | "pause" | "resume" | "end";
}): Promise<{
  session: LiveSessionDoc;
  releasedSlots?: number;
  remainingGlobalCount?: number;
}> {
  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertHostAccess(session, params.auth);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const next: LiveSessionDoc = { ...session, updatedAt: nowIso };
  let eventType = "";

  if (params.action === "start") {
    if (session.status !== "waiting") {
      throw new LiveHubHttpError(
        409,
        "INVALID_STATE_TRANSITION",
        `Cannot start session from status "${session.status}".`
      );
    }
    next.status = "running";
    next.startedAt = nowIso;
    next.startedAtMs = nowMs;
    next.endsAtMs = nowMs + session.durationSec * 1000;
    next.endsAt = new Date(next.endsAtMs).toISOString();
    eventType = "session:started";
  } else if (params.action === "pause") {
    if (session.status !== "running") {
      throw new LiveHubHttpError(
        409,
        "INVALID_STATE_TRANSITION",
        `Cannot pause session from status "${session.status}".`
      );
    }
    next.status = "paused";
    next.pausedAtMs = nowMs;
    eventType = "session:paused";
  } else if (params.action === "resume") {
    if (session.status !== "paused") {
      throw new LiveHubHttpError(
        409,
        "INVALID_STATE_TRANSITION",
        `Cannot resume session from status "${session.status}".`
      );
    }
    const pausedDeltaMs = session.pausedAtMs > 0 ? Math.max(0, nowMs - session.pausedAtMs) : 0;
    next.status = "running";
    next.totalPausedMs = (session.totalPausedMs || 0) + pausedDeltaMs;
    next.pausedAtMs = 0;
    next.endsAtMs = (session.endsAtMs || nowMs + session.durationSec * 1000) + pausedDeltaMs;
    next.endsAt = new Date(next.endsAtMs).toISOString();
    eventType = "session:resumed";
  } else if (params.action === "end") {
    if (session.status === "ended") {
      return { session };
    }
    next.status = "ended";
    next.endedAt = nowIso;
    eventType = "session:ended";
  }

  const db = getLiveFirestore();
  await db.collection(LIVE_COLLECTIONS.sessions).doc(session.id).set(next, { merge: true });

  const store = getLiveStateStore();
  let releasedSlots: number | undefined;
  let remainingGlobalCount: number | undefined;

  if (params.action === "end") {
    // Persist final standings into eduGamesResults
    const parts = rankLiveParticipants(await loadSessionParticipants(session.id));
    if (parts.length > 0) {
      const batch = db.batch();
      for (const p of parts) {
        const resId = `res_live3_${session.id}_${p.studentId}`;
        batch.set(db.collection(LIVE_COLLECTIONS.results).doc(resId), {
          id: resId,
          gameId: session.gameId,
          gameTitle: session.gameTitle,
          gameStyle: session.gameStyle,
          validationTier: session.validationTier,
          practiceOnlyWatermark: session.practiceOnlyWatermark,
          mode: "live",
          sessionId: session.id,
          schoolId: p.schoolId || session.schoolId || "",
          studentId: p.studentId,
          studentName: p.studentName,
          grade: p.grade,
          score: p.score,
          correctAnswers: p.correctAnswers,
          incorrectAnswers: p.incorrectAnswers,
          timeTakenSec: p.timeTakenSec,
          rank: p.rank,
          totalParticipants: parts.length,
          submittedAt: nowIso,
        });
      }
      await batch.commit();
    }

    // Immediately release ALL student slots for this session from global cap
    try {
      const rel = await store.releaseSession(session.id, nowMs);
      releasedSlots = rel.releasedCount;
      remainingGlobalCount = rel.remainingGlobalCount;
      await store.deleteCodeMapping(session.sessionCode);
    } catch {
      // Redis offline — session is durably marked ended in Firestore
    }
  }

  try {
    await store.setSessionMeta(session.id, next as unknown as Record<string, unknown>);
    await store.appendEvent(session.id, eventType, {
      sessionId: session.id,
      status: next.status,
      startedAtMs: next.startedAtMs,
      endsAtMs: next.endsAtMs,
      totalPausedMs: next.totalPausedMs,
      serverNowMs: nowMs,
    });
  } catch {
    // Ignore if Redis offline
  }

  return { session: next, releasedSlots, remainingGlobalCount };
}

export async function releaseOfflineSlots(params: {
  auth: LiveAuthUser;
  sessionId: string;
  inactiveSeconds?: number;
}): Promise<{
  releasedCount: number;
  remainingGlobalCount: number;
  remainingSessionCount: number;
}> {
  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertHostAccess(session, params.auth);

  const nowMs = Date.now();
  const inactiveSec = Math.max(15, Math.min(180, Number(params.inactiveSeconds) || 60));
  // Since lease score = lastSeen + 180s, someone inactive >= inactiveSec has score <= now + (180 - inactiveSec)s
  const thresholdScoreMs = nowMs + (LIVE_CONSTANTS.LEASE_GRACE_MS - inactiveSec * 1000);
  const store = getLiveStateStore();
  return store.releaseOffline(session.id, nowMs, thresholdScoreMs);
}

// ============================================================================
// 8. HOST PERFORMANCE REPORT & PER-QUESTION ANALYTICS
// ============================================================================
export async function buildSessionReport(params: {
  auth: LiveAuthUser;
  sessionId: string;
}) {
  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }
  assertHostAccess(session, params.auth);

  const db = getLiveFirestore();
  const [participants, answersSnap, answerKeys] = await Promise.all([
    loadSessionParticipants(session.id),
    db.collection(LIVE_COLLECTIONS.answers).where("sessionId", "==", session.id).get(),
    loadAnswerKeys(session.id),
  ]);

  const ranked = rankLiveParticipants(participants);
  const answers = answersSnap.docs.map((d) => d.data() as LiveAnswerRecordDoc);

  const perQuestionStats = (answerKeys?.items || []).map((k) => {
    const qAns = answers.filter((a) => a.qIdx === k.qIdx);
    const correctCount = qAns.filter((a) => a.isCorrect).length;
    const totalAttempts = qAns.length;
    const avgResponseMs =
      totalAttempts > 0
        ? Math.round(qAns.reduce((s, a) => s + (Number(a.responseTimeMs) || 0), 0) / totalAttempts)
        : 0;
    return {
      qIdx: k.qIdx,
      prompt: k.prompt,
      correctCount,
      incorrectCount: totalAttempts - correctCount,
      totalAttempts,
      accuracyPct: totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0,
      avgResponseMs,
    };
  });

  const avgScore =
    ranked.length > 0
      ? Math.round(ranked.reduce((s, p) => s + (Number(p.score) || 0), 0) / ranked.length)
      : 0;

  return {
    success: true,
    session,
    validationTier: session.validationTier,
    practiceOnlyWatermark: session.practiceOnlyWatermark,
    summary: {
      totalParticipants: ranked.length,
      completedParticipants: ranked.filter((p) => p.status === "completed").length,
      averageScore: avgScore,
      totalValidatedAnswers: answers.length,
      flaggedParticipants: ranked.filter((p) => (p.suspiciousFlags || []).length > 0).length,
    },
    standings: ranked,
    perQuestionStats,
  };
}

// ============================================================================
// 9. EVENT POLLING & ACTIVE SESSION LISTS
// ============================================================================
export async function pollSessionEvents(params: {
  auth: LiveAuthUser;
  sessionId: string;
  sinceId: number;
}): Promise<{
  events: LiveStreamEvent[];
  lastEventId: number;
  sessionStatus: LiveSessionStatus;
  serverNowMs: number;
  redisOnline: boolean;
}> {
  const session = await loadSessionDoc(params.sessionId);
  if (!session) {
    throw new LiveHubHttpError(404, "SESSION_NOT_FOUND", "Live session not found.");
  }

  if (params.auth.role === "student") {
    assertStudentSchoolAccess(session, params.auth);
    // Refresh 180s grace lease automatically on polling fallback
    try {
      const store = getLiveStateStore();
      await store.heartbeatStudent({
        sessionId: session.id,
        studentId: params.auth.id,
        nowMs: Date.now(),
        globalMax: getGlobalMaxStudents(),
        sessionMax: session.maxParticipants,
      });
    } catch {
      // Allow polling status read even during Redis outage
    }
  } else {
    assertHostAccess(session, params.auth);
  }

  let events: LiveStreamEvent[] = [];
  let redisOnline = true;
  try {
    const store = getLiveStateStore();
    events = await store.getEventsSince(session.id, params.sinceId);
  } catch {
    redisOnline = false;
  }

  const lastEventId =
    events.length > 0 ? events[events.length - 1].id : params.sinceId;

  return {
    events,
    lastEventId,
    sessionStatus: session.status,
    serverNowMs: Date.now(),
    redisOnline,
  };
}

export async function listActiveSessionsForUser(auth: LiveAuthUser): Promise<LiveSessionDoc[]> {
  const db = getLiveFirestore();
  const snap = await db
    .collection(LIVE_COLLECTIONS.sessions)
    .where("status", "in", ["waiting", "running", "paused"])
    .get();

  const all = snap.docs.map((d) => d.data() as LiveSessionDoc);
  if (auth.role === "admin") return all;
  if (auth.role === "teacher") {
    return all.filter((s) => s.hostId === auth.id || (s.schoolId && s.schoolId === auth.schoolId));
  }
  return all.filter(
    (s) => s.visibility === "PUBLIC" || (s.schoolId && s.schoolId === auth.schoolId)
  );
}
