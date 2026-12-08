// ============================================================================
// AGARAM DHINES EDU GAMES — SHARED REDIS STATE STORE (PHASE 3A)
// ============================================================================
// Architecture Policy (Option V1 — Fail-Closed Global 100-Student Authority):
// 1. Primary backend: Upstash Redis (`@upstash/redis`) via REST + atomic Lua.
// 2. Production / Vercel Fail-Closed Guarantee: If UPSTASH_REDIS_REST_URL or
//    UPSTASH_REDIS_REST_TOKEN are missing on Vercel or in NODE_ENV=production,
//    capacity/join operations FAIL CLOSED with HTTP 503 — NEVER silently
//    falling back to instance-local RAM for the global 100-student limit.
// 3. Explicit Local Test Adapter: Activated ONLY when
//    `EDU_LIVE_ALLOW_LOCAL_TEST_REDIS === "true"` AND NOT on Vercel, executing
//    the exact same atomic semantics for local verification & outage testing.
// ============================================================================

import { Redis } from "@upstash/redis";
import {
  ACQUIRE_ANSWER_LOCK_LUA,
  ADMIT_STUDENT_LUA,
  COMMIT_ANSWER_LUA,
  CONSUME_STREAM_TICKET_LUA,
  HEARTBEAT_STUDENT_LUA,
  LIVE_CONSTANTS,
  LIVE_REDIS_KEYS,
  RELEASE_OFFLINE_LUA,
  RELEASE_SESSION_LUA,
  RELEASE_STUDENT_LUA,
  ROLLBACK_ANSWER_LOCK_LUA,
} from "./liveCapacityScripts";

export class RedisUnavailableError extends Error {
  public readonly statusCode = 503;
  public readonly code = "REDIS_UNAVAILABLE";
  constructor(message: string) {
    super(message);
    this.name = "RedisUnavailableError";
  }
}

export type AdmitStatus =
  | "ADMITTED"
  | "RECONNECTED"
  | "GLOBAL_CAPACITY_FULL"
  | "SESSION_FULL";

export interface AdmitResult {
  status: AdmitStatus;
  globalActiveCount: number;
  sessionActiveCount: number;
  leaseExpiresAtMs: number;
}

export interface AnswerLockAcquireResult {
  state: "ACQUIRED" | "COMMITTED" | "IN_FLIGHT";
  existingPayload: string;
}

export interface LiveStreamEvent {
  id: number;
  type: string;
  ts: number;
  payload: Record<string, unknown>;
}

export interface ILiveStateStore {
  readonly mode: "upstash" | "local_test" | "fail_closed";
  isAvailable(): boolean;

  admitStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult>;

  heartbeatStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult>;

  releaseStudent(sessionId: string, studentId: string, nowMs: number): Promise<{
    removed: number;
    globalActiveCount: number;
    sessionActiveCount: number;
  }>;

  releaseSession(sessionId: string, nowMs: number): Promise<{
    releasedCount: number;
    remainingGlobalCount: number;
  }>;

  releaseOffline(
    sessionId: string,
    nowMs: number,
    inactiveThresholdScoreMs: number
  ): Promise<{
    releasedCount: number;
    remainingGlobalCount: number;
    remainingSessionCount: number;
  }>;

  getCapacityCounts(
    nowMs: number,
    sessionId?: string
  ): Promise<{ globalActiveCount: number; sessionActiveCount: number }>;

  acquireAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string,
    pendingTtlMs?: number
  ): Promise<AnswerLockAcquireResult>;

  commitAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    committedJson: string,
    committedTtlMs?: number
  ): Promise<void>;

  rollbackAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string
  ): Promise<boolean>;

  setSessionMeta(sessionId: string, meta: Record<string, unknown>): Promise<void>;
  getSessionMeta(sessionId: string): Promise<Record<string, unknown> | null>;

  setCodeMapping(joinCode: string, sessionId: string): Promise<void>;
  getSessionIdByCode(joinCode: string): Promise<string | null>;
  deleteCodeMapping(joinCode: string): Promise<void>;

  setAnswerKeys(sessionId: string, keys: Record<string, unknown>): Promise<void>;
  getAnswerKeys(sessionId: string): Promise<Record<string, unknown> | null>;

  appendEvent(
    sessionId: string,
    type: string,
    payload: Record<string, unknown>
  ): Promise<LiveStreamEvent>;
  getEventsSince(sessionId: string, sinceId: number): Promise<LiveStreamEvent[]>;

  issueStreamTicket(
    ticketId: string,
    payloadJson: string,
    ttlSec?: number
  ): Promise<void>;
  consumeStreamTicket(ticketId: string): Promise<string | null>;
}

// ============================================================================
// 1. REAL UPSTASH REDIS ADAPTER (Vercel Serverless & Preview/Production)
// ============================================================================
class UpstashLiveStateStore implements ILiveStateStore {
  public readonly mode = "upstash" as const;
  private redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token });
  }

  isAvailable(): boolean {
    return true;
  }

  private wrapError(op: string, err: unknown): never {
    const msg = err instanceof Error ? err.message : String(err);
    throw new RedisUnavailableError(`Upstash Redis error during ${op}: ${msg}`);
  }

  async admitStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult> {
    const graceMs = params.leaseGraceMs ?? LIVE_CONSTANTS.LEASE_GRACE_MS;
    const expiresAtMs = params.nowMs + graceMs;
    const member = `${params.sessionId}:${params.studentId}`;
    try {
      const res = (await this.redis.eval(
        ADMIT_STUDENT_LUA,
        [
          LIVE_REDIS_KEYS.globalActiveStudents,
          LIVE_REDIS_KEYS.sessionActiveStudents(params.sessionId),
        ],
        [
          member,
          String(params.nowMs),
          String(expiresAtMs),
          String(params.globalMax),
          String(params.sessionMax),
          String(LIVE_CONSTANTS.SESSION_DATA_TTL_SEC * 1000),
        ]
      )) as [AdmitStatus, number, number];

      return {
        status: res[0],
        globalActiveCount: Number(res[1]) || 0,
        sessionActiveCount: Number(res[2]) || 0,
        leaseExpiresAtMs: expiresAtMs,
      };
    } catch (err) {
      this.wrapError("admitStudent", err);
    }
  }

  async heartbeatStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult> {
    const graceMs = params.leaseGraceMs ?? LIVE_CONSTANTS.LEASE_GRACE_MS;
    const expiresAtMs = params.nowMs + graceMs;
    const member = `${params.sessionId}:${params.studentId}`;
    try {
      const res = (await this.redis.eval(
        HEARTBEAT_STUDENT_LUA,
        [
          LIVE_REDIS_KEYS.globalActiveStudents,
          LIVE_REDIS_KEYS.sessionActiveStudents(params.sessionId),
        ],
        [
          member,
          String(params.nowMs),
          String(expiresAtMs),
          String(params.globalMax),
          String(params.sessionMax),
          String(LIVE_CONSTANTS.SESSION_DATA_TTL_SEC * 1000),
        ]
      )) as [AdmitStatus, number, number];
      return {
        status: res[0],
        globalActiveCount: Number(res[1]) || 0,
        sessionActiveCount: Number(res[2]) || 0,
        leaseExpiresAtMs: expiresAtMs,
      };
    } catch (err) {
      this.wrapError("heartbeatStudent", err);
    }
  }

  async releaseStudent(sessionId: string, studentId: string, nowMs: number) {
    const member = `${sessionId}:${studentId}`;
    try {
      const res = (await this.redis.eval(
        RELEASE_STUDENT_LUA,
        [
          LIVE_REDIS_KEYS.globalActiveStudents,
          LIVE_REDIS_KEYS.sessionActiveStudents(sessionId),
        ],
        [member, String(nowMs)]
      )) as [number, number, number];
      return {
        removed: Number(res[0]) || 0,
        globalActiveCount: Number(res[1]) || 0,
        sessionActiveCount: Number(res[2]) || 0,
      };
    } catch (err) {
      this.wrapError("releaseStudent", err);
    }
  }

  async releaseSession(sessionId: string, nowMs: number) {
    try {
      const res = (await this.redis.eval(
        RELEASE_SESSION_LUA,
        [
          LIVE_REDIS_KEYS.globalActiveStudents,
          LIVE_REDIS_KEYS.sessionActiveStudents(sessionId),
        ],
        [String(nowMs)]
      )) as [number, number];
      return {
        releasedCount: Number(res[0]) || 0,
        remainingGlobalCount: Number(res[1]) || 0,
      };
    } catch (err) {
      this.wrapError("releaseSession", err);
    }
  }

  async releaseOffline(
    sessionId: string,
    nowMs: number,
    inactiveThresholdScoreMs: number
  ) {
    try {
      const res = (await this.redis.eval(
        RELEASE_OFFLINE_LUA,
        [
          LIVE_REDIS_KEYS.globalActiveStudents,
          LIVE_REDIS_KEYS.sessionActiveStudents(sessionId),
        ],
        [String(nowMs), String(inactiveThresholdScoreMs)]
      )) as [number, number, number];
      return {
        releasedCount: Number(res[0]) || 0,
        remainingGlobalCount: Number(res[1]) || 0,
        remainingSessionCount: Number(res[2]) || 0,
      };
    } catch (err) {
      this.wrapError("releaseOffline", err);
    }
  }

  async getCapacityCounts(nowMs: number, sessionId?: string) {
    try {
      await this.redis.zremrangebyscore(
        LIVE_REDIS_KEYS.globalActiveStudents,
        "-inf",
        nowMs
      );
      const globalActiveCount = Number(
        await this.redis.zcard(LIVE_REDIS_KEYS.globalActiveStudents)
      );
      let sessionActiveCount = 0;
      if (sessionId) {
        const sKey = LIVE_REDIS_KEYS.sessionActiveStudents(sessionId);
        await this.redis.zremrangebyscore(sKey, "-inf", nowMs);
        sessionActiveCount = Number(await this.redis.zcard(sKey));
      }
      return { globalActiveCount, sessionActiveCount };
    } catch (err) {
      this.wrapError("getCapacityCounts", err);
    }
  }

  async acquireAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string,
    pendingTtlMs = LIVE_CONSTANTS.PENDING_ANSWER_LOCK_TTL_MS
  ): Promise<AnswerLockAcquireResult> {
    try {
      const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
      const res = (await this.redis.eval(
        ACQUIRE_ANSWER_LOCK_LUA,
        [key],
        [`PENDING_WRITE:${submissionId}`, String(pendingTtlMs)]
      )) as ["ACQUIRED" | "COMMITTED" | "IN_FLIGHT", string];
      return {
        state: res[0],
        existingPayload: String(res[1] || ""),
      };
    } catch (err) {
      this.wrapError("acquireAnswerLock", err);
    }
  }

  async commitAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    committedJson: string,
    committedTtlMs = LIVE_CONSTANTS.COMMITTED_ANSWER_TTL_MS
  ): Promise<void> {
    try {
      const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
      await this.redis.eval(
        COMMIT_ANSWER_LUA,
        [key],
        [`COMMITTED:${committedJson}`, String(committedTtlMs)]
      );
    } catch (err) {
      this.wrapError("commitAnswerLock", err);
    }
  }

  async rollbackAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string
  ): Promise<boolean> {
    try {
      const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
      const deleted = await this.redis.eval(
        ROLLBACK_ANSWER_LOCK_LUA,
        [key],
        [`PENDING_WRITE:${submissionId}`]
      );
      return Number(deleted) === 1;
    } catch (err) {
      this.wrapError("rollbackAnswerLock", err);
    }
  }

  async setSessionMeta(sessionId: string, meta: Record<string, unknown>) {
    try {
      await this.redis.set(
        LIVE_REDIS_KEYS.sessionMeta(sessionId),
        JSON.stringify(meta),
        { ex: LIVE_CONSTANTS.SESSION_DATA_TTL_SEC }
      );
    } catch (err) {
      this.wrapError("setSessionMeta", err);
    }
  }

  async getSessionMeta(sessionId: string) {
    try {
      const raw = await this.redis.get(LIVE_REDIS_KEYS.sessionMeta(sessionId));
      if (!raw) return null;
      return typeof raw === "string"
        ? (JSON.parse(raw) as Record<string, unknown>)
        : (raw as Record<string, unknown>);
    } catch (err) {
      this.wrapError("getSessionMeta", err);
    }
  }

  async setCodeMapping(joinCode: string, sessionId: string) {
    try {
      await this.redis.set(LIVE_REDIS_KEYS.sessionCodeMap(joinCode), sessionId, {
        ex: LIVE_CONSTANTS.SESSION_DATA_TTL_SEC,
      });
    } catch (err) {
      this.wrapError("setCodeMapping", err);
    }
  }

  async getSessionIdByCode(joinCode: string) {
    try {
      const val = await this.redis.get<string>(
        LIVE_REDIS_KEYS.sessionCodeMap(joinCode)
      );
      return val ? String(val) : null;
    } catch (err) {
      this.wrapError("getSessionIdByCode", err);
    }
  }

  async deleteCodeMapping(joinCode: string) {
    try {
      await this.redis.del(LIVE_REDIS_KEYS.sessionCodeMap(joinCode));
    } catch (err) {
      this.wrapError("deleteCodeMapping", err);
    }
  }

  async setAnswerKeys(sessionId: string, keys: Record<string, unknown>) {
    try {
      await this.redis.set(
        LIVE_REDIS_KEYS.sessionAnswerKeys(sessionId),
        JSON.stringify(keys),
        { ex: LIVE_CONSTANTS.SESSION_DATA_TTL_SEC }
      );
    } catch (err) {
      this.wrapError("setAnswerKeys", err);
    }
  }

  async getAnswerKeys(sessionId: string) {
    try {
      const raw = await this.redis.get(LIVE_REDIS_KEYS.sessionAnswerKeys(sessionId));
      if (!raw) return null;
      return typeof raw === "string"
        ? (JSON.parse(raw) as Record<string, unknown>)
        : (raw as Record<string, unknown>);
    } catch (err) {
      this.wrapError("getAnswerKeys", err);
    }
  }

  async appendEvent(
    sessionId: string,
    type: string,
    payload: Record<string, unknown>
  ): Promise<LiveStreamEvent> {
    try {
      const seqKey = LIVE_REDIS_KEYS.sessionEventSeq(sessionId);
      const listKey = LIVE_REDIS_KEYS.sessionEvents(sessionId);
      const id = Number(await this.redis.incr(seqKey));
      const event: LiveStreamEvent = { id, type, ts: Date.now(), payload };
      await this.redis.rpush(listKey, JSON.stringify(event));
      await this.redis.ltrim(listKey, -LIVE_CONSTANTS.EVENT_LOG_MAX_LEN, -1);
      await this.redis.expire(seqKey, LIVE_CONSTANTS.SESSION_DATA_TTL_SEC);
      await this.redis.expire(listKey, LIVE_CONSTANTS.SESSION_DATA_TTL_SEC);
      return event;
    } catch (err) {
      this.wrapError("appendEvent", err);
    }
  }

  async getEventsSince(sessionId: string, sinceId: number): Promise<LiveStreamEvent[]> {
    try {
      const listKey = LIVE_REDIS_KEYS.sessionEvents(sessionId);
      const items = await this.redis.lrange<string>(listKey, 0, -1);
      const out: LiveStreamEvent[] = [];
      for (const raw of items || []) {
        const parsed: LiveStreamEvent =
          typeof raw === "string" ? JSON.parse(raw) : (raw as unknown as LiveStreamEvent);
        if (parsed && parsed.id > sinceId) out.push(parsed);
      }
      return out;
    } catch (err) {
      this.wrapError("getEventsSince", err);
    }
  }

  async issueStreamTicket(
    ticketId: string,
    payloadJson: string,
    ttlSec = LIVE_CONSTANTS.STREAM_TICKET_TTL_SEC
  ) {
    try {
      await this.redis.set(LIVE_REDIS_KEYS.streamTicket(ticketId), payloadJson, {
        ex: ttlSec,
      });
    } catch (err) {
      this.wrapError("issueStreamTicket", err);
    }
  }

  async consumeStreamTicket(ticketId: string): Promise<string | null> {
    try {
      const raw = (await this.redis.eval(
        CONSUME_STREAM_TICKET_LUA,
        [LIVE_REDIS_KEYS.streamTicket(ticketId)],
        []
      )) as string;
      return raw ? String(raw) : null;
    } catch (err) {
      this.wrapError("consumeStreamTicket", err);
    }
  }
}

// ============================================================================
// 2. FAIL-CLOSED GUARD STORE (Used in Vercel/Production when Upstash unconfigured)
// ============================================================================
class FailClosedLiveStateStore implements ILiveStateStore {
  public readonly mode = "fail_closed" as const;

  isAvailable(): boolean {
    return false;
  }

  private deny(op: string): never {
    throw new RedisUnavailableError(
      `Live Hub shared Redis store is unavailable (${op}). Configure UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.`
    );
  }

  async admitStudent(): Promise<AdmitResult> {
    this.deny("admitStudent");
  }
  async heartbeatStudent(): Promise<AdmitResult> {
    this.deny("heartbeatStudent");
  }
  async releaseStudent(): Promise<{
    removed: number;
    globalActiveCount: number;
    sessionActiveCount: number;
  }> {
    this.deny("releaseStudent");
  }
  async releaseSession(): Promise<{
    releasedCount: number;
    remainingGlobalCount: number;
  }> {
    this.deny("releaseSession");
  }
  async releaseOffline(): Promise<{
    releasedCount: number;
    remainingGlobalCount: number;
    remainingSessionCount: number;
  }> {
    this.deny("releaseOffline");
  }
  async getCapacityCounts(): Promise<{
    globalActiveCount: number;
    sessionActiveCount: number;
  }> {
    this.deny("getCapacityCounts");
  }
  async acquireAnswerLock(): Promise<AnswerLockAcquireResult> {
    this.deny("acquireAnswerLock");
  }
  async commitAnswerLock(): Promise<void> {
    this.deny("commitAnswerLock");
  }
  async rollbackAnswerLock(): Promise<boolean> {
    this.deny("rollbackAnswerLock");
  }
  async setSessionMeta(): Promise<void> {
    this.deny("setSessionMeta");
  }
  async getSessionMeta(): Promise<Record<string, unknown> | null> {
    this.deny("getSessionMeta");
  }
  async setCodeMapping(): Promise<void> {
    this.deny("setCodeMapping");
  }
  async getSessionIdByCode(): Promise<string | null> {
    this.deny("getSessionIdByCode");
  }
  async deleteCodeMapping(): Promise<void> {
    this.deny("deleteCodeMapping");
  }
  async setAnswerKeys(): Promise<void> {
    this.deny("setAnswerKeys");
  }
  async getAnswerKeys(): Promise<Record<string, unknown> | null> {
    this.deny("getAnswerKeys");
  }
  async appendEvent(): Promise<LiveStreamEvent> {
    this.deny("appendEvent");
  }
  async getEventsSince(): Promise<LiveStreamEvent[]> {
    this.deny("getEventsSince");
  }
  async issueStreamTicket(): Promise<void> {
    this.deny("issueStreamTicket");
  }
  async consumeStreamTicket(): Promise<string | null> {
    this.deny("consumeStreamTicket");
  }
}

// ============================================================================
// 3. EXPLICIT LOCAL-TEST REDIS SIMULATOR (Non-Vercel Local Verification ONLY)
// Executes exact atomic Lua semantics + supports simulated Redis outage tests.
// ============================================================================
export class LocalTestRedisAdapter implements ILiveStateStore {
  public readonly mode = "local_test" as const;
  private globalZset = new Map<string, number>();
  private sessionZsets = new Map<string, Map<string, number>>();
  private kv = new Map<string, { val: string; expiresAtMs: number }>();
  private eventSeq = new Map<string, number>();
  private eventLogs = new Map<string, LiveStreamEvent[]>();
  private simulatedOutage = false;

  public setSimulatedOutage(outage: boolean): void {
    this.simulatedOutage = outage;
  }

  public clearAll(): void {
    this.globalZset.clear();
    this.sessionZsets.clear();
    this.kv.clear();
    this.eventSeq.clear();
    this.eventLogs.clear();
  }

  isAvailable(): boolean {
    return !this.simulatedOutage;
  }

  private assertOnline(op: string): void {
    if (this.simulatedOutage) {
      throw new RedisUnavailableError(`Simulated Redis outage during ${op}`);
    }
  }

  private evictZset(z: Map<string, number>, nowMs: number): void {
    for (const [m, score] of z.entries()) {
      if (score <= nowMs) z.delete(m);
    }
  }

  private getSessionZset(sessionId: string): Map<string, number> {
    let s = this.sessionZsets.get(sessionId);
    if (!s) {
      s = new Map<string, number>();
      this.sessionZsets.set(sessionId, s);
    }
    return s;
  }

  private getKv(key: string): string | null {
    const entry = this.kv.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAtMs) {
      this.kv.delete(key);
      return null;
    }
    return entry.val;
  }

  private setKv(key: string, val: string, ttlMs: number): void {
    this.kv.set(key, { val, expiresAtMs: Date.now() + ttlMs });
  }

  async admitStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult> {
    this.assertOnline("admitStudent");
    const graceMs = params.leaseGraceMs ?? LIVE_CONSTANTS.LEASE_GRACE_MS;
    const expiresAtMs = params.nowMs + graceMs;
    const member = `${params.sessionId}:${params.studentId}`;
    const sZset = this.getSessionZset(params.sessionId);

    this.evictZset(this.globalZset, params.nowMs);
    this.evictZset(sZset, params.nowMs);

    if (this.globalZset.has(member)) {
      this.globalZset.set(member, expiresAtMs);
      sZset.set(member, expiresAtMs);
      return {
        status: "RECONNECTED",
        globalActiveCount: this.globalZset.size,
        sessionActiveCount: sZset.size,
        leaseExpiresAtMs: expiresAtMs,
      };
    }

    if (this.globalZset.size >= params.globalMax) {
      return {
        status: "GLOBAL_CAPACITY_FULL",
        globalActiveCount: this.globalZset.size,
        sessionActiveCount: sZset.size,
        leaseExpiresAtMs: 0,
      };
    }

    if (sZset.size >= params.sessionMax) {
      return {
        status: "SESSION_FULL",
        globalActiveCount: this.globalZset.size,
        sessionActiveCount: sZset.size,
        leaseExpiresAtMs: 0,
      };
    }

    this.globalZset.set(member, expiresAtMs);
    sZset.set(member, expiresAtMs);
    return {
      status: "ADMITTED",
      globalActiveCount: this.globalZset.size,
      sessionActiveCount: sZset.size,
      leaseExpiresAtMs: expiresAtMs,
    };
  }

  async heartbeatStudent(params: {
    sessionId: string;
    studentId: string;
    nowMs: number;
    globalMax: number;
    sessionMax: number;
    leaseGraceMs?: number;
  }): Promise<AdmitResult> {
    return this.admitStudent(params);
  }

  async releaseStudent(sessionId: string, studentId: string, nowMs: number) {
    this.assertOnline("releaseStudent");
    const member = `${sessionId}:${studentId}`;
    const sZset = this.getSessionZset(sessionId);
    this.evictZset(this.globalZset, nowMs);
    this.evictZset(sZset, nowMs);
    const removed = this.globalZset.delete(member) ? 1 : 0;
    sZset.delete(member);
    return {
      removed,
      globalActiveCount: this.globalZset.size,
      sessionActiveCount: sZset.size,
    };
  }

  async releaseSession(sessionId: string, nowMs: number) {
    this.assertOnline("releaseSession");
    this.evictZset(this.globalZset, nowMs);
    const sZset = this.sessionZsets.get(sessionId);
    let releasedCount = 0;
    if (sZset) {
      for (const m of sZset.keys()) {
        if (this.globalZset.delete(m)) releasedCount++;
      }
      this.sessionZsets.delete(sessionId);
    }
    return { releasedCount, remainingGlobalCount: this.globalZset.size };
  }

  async releaseOffline(
    sessionId: string,
    nowMs: number,
    inactiveThresholdScoreMs: number
  ) {
    this.assertOnline("releaseOffline");
    this.evictZset(this.globalZset, nowMs);
    const sZset = this.getSessionZset(sessionId);
    let releasedCount = 0;
    for (const [m, score] of Array.from(sZset.entries())) {
      if (score <= inactiveThresholdScoreMs) {
        if (this.globalZset.delete(m)) releasedCount++;
        sZset.delete(m);
      }
    }
    return {
      releasedCount,
      remainingGlobalCount: this.globalZset.size,
      remainingSessionCount: sZset.size,
    };
  }

  async getCapacityCounts(nowMs: number, sessionId?: string) {
    this.assertOnline("getCapacityCounts");
    this.evictZset(this.globalZset, nowMs);
    let sessionActiveCount = 0;
    if (sessionId) {
      const sZset = this.getSessionZset(sessionId);
      this.evictZset(sZset, nowMs);
      sessionActiveCount = sZset.size;
    }
    return {
      globalActiveCount: this.globalZset.size,
      sessionActiveCount,
    };
  }

  async acquireAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string,
    pendingTtlMs = LIVE_CONSTANTS.PENDING_ANSWER_LOCK_TTL_MS
  ): Promise<AnswerLockAcquireResult> {
    this.assertOnline("acquireAnswerLock");
    const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
    const existing = this.getKv(key);
    if (existing) {
      if (existing.startsWith("COMMITTED:")) {
        return { state: "COMMITTED", existingPayload: existing.slice(10) };
      }
      return { state: "IN_FLIGHT", existingPayload: existing };
    }
    this.setKv(key, `PENDING_WRITE:${submissionId}`, pendingTtlMs);
    return { state: "ACQUIRED", existingPayload: "" };
  }

  async commitAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    committedJson: string,
    committedTtlMs = LIVE_CONSTANTS.COMMITTED_ANSWER_TTL_MS
  ): Promise<void> {
    this.assertOnline("commitAnswerLock");
    const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
    this.setKv(key, `COMMITTED:${committedJson}`, committedTtlMs);
  }

  async rollbackAnswerLock(
    sessionId: string,
    studentId: string,
    qIdx: number,
    submissionId: string
  ): Promise<boolean> {
    this.assertOnline("rollbackAnswerLock");
    const key = LIVE_REDIS_KEYS.answerLock(sessionId, studentId, qIdx);
    const existing = this.getKv(key);
    if (existing === `PENDING_WRITE:${submissionId}`) {
      this.kv.delete(key);
      return true;
    }
    return false;
  }

  async setSessionMeta(sessionId: string, meta: Record<string, unknown>) {
    this.assertOnline("setSessionMeta");
    this.setKv(
      LIVE_REDIS_KEYS.sessionMeta(sessionId),
      JSON.stringify(meta),
      LIVE_CONSTANTS.SESSION_DATA_TTL_SEC * 1000
    );
  }

  async getSessionMeta(sessionId: string) {
    this.assertOnline("getSessionMeta");
    const raw = this.getKv(LIVE_REDIS_KEYS.sessionMeta(sessionId));
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }

  async setCodeMapping(joinCode: string, sessionId: string) {
    this.assertOnline("setCodeMapping");
    this.setKv(
      LIVE_REDIS_KEYS.sessionCodeMap(joinCode),
      sessionId,
      LIVE_CONSTANTS.SESSION_DATA_TTL_SEC * 1000
    );
  }

  async getSessionIdByCode(joinCode: string) {
    this.assertOnline("getSessionIdByCode");
    return this.getKv(LIVE_REDIS_KEYS.sessionCodeMap(joinCode));
  }

  async deleteCodeMapping(joinCode: string) {
    this.assertOnline("deleteCodeMapping");
    this.kv.delete(LIVE_REDIS_KEYS.sessionCodeMap(joinCode));
  }

  async setAnswerKeys(sessionId: string, keys: Record<string, unknown>) {
    this.assertOnline("setAnswerKeys");
    this.setKv(
      LIVE_REDIS_KEYS.sessionAnswerKeys(sessionId),
      JSON.stringify(keys),
      LIVE_CONSTANTS.SESSION_DATA_TTL_SEC * 1000
    );
  }

  async getAnswerKeys(sessionId: string) {
    this.assertOnline("getAnswerKeys");
    const raw = this.getKv(LIVE_REDIS_KEYS.sessionAnswerKeys(sessionId));
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }

  async appendEvent(
    sessionId: string,
    type: string,
    payload: Record<string, unknown>
  ): Promise<LiveStreamEvent> {
    this.assertOnline("appendEvent");
    const id = (this.eventSeq.get(sessionId) || 0) + 1;
    this.eventSeq.set(sessionId, id);
    const event: LiveStreamEvent = { id, type, ts: Date.now(), payload };
    const log = this.eventLogs.get(sessionId) || [];
    log.push(event);
    if (log.length > LIVE_CONSTANTS.EVENT_LOG_MAX_LEN) {
      log.splice(0, log.length - LIVE_CONSTANTS.EVENT_LOG_MAX_LEN);
    }
    this.eventLogs.set(sessionId, log);
    return event;
  }

  async getEventsSince(sessionId: string, sinceId: number): Promise<LiveStreamEvent[]> {
    this.assertOnline("getEventsSince");
    const log = this.eventLogs.get(sessionId) || [];
    return log.filter((e) => e.id > sinceId);
  }

  async issueStreamTicket(
    ticketId: string,
    payloadJson: string,
    ttlSec = LIVE_CONSTANTS.STREAM_TICKET_TTL_SEC
  ) {
    this.assertOnline("issueStreamTicket");
    this.setKv(LIVE_REDIS_KEYS.streamTicket(ticketId), payloadJson, ttlSec * 1000);
  }

  async consumeStreamTicket(ticketId: string): Promise<string | null> {
    this.assertOnline("consumeStreamTicket");
    const key = LIVE_REDIS_KEYS.streamTicket(ticketId);
    const val = this.getKv(key);
    if (!val) return null;
    this.kv.delete(key);
    return val;
  }
}

// ============================================================================
// SINGLETON FACTORY
// ============================================================================
let cachedStore: ILiveStateStore | null = null;
let localTestAdapterRef: LocalTestRedisAdapter | null = null;

export function getLiveStateStore(): ILiveStateStore {
  if (cachedStore) return cachedStore;

  const upstashUrl = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const upstashToken = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();

  if (upstashUrl && upstashToken) {
    cachedStore = new UpstashLiveStateStore(upstashUrl, upstashToken);
    return cachedStore;
  }

  // Strict fail-closed policy in Vercel or production environments
  const isVercelOrProd = Boolean(process.env.VERCEL_ENV) || process.env.NODE_ENV === "production";
  if (!isVercelOrProd && process.env.EDU_LIVE_ALLOW_LOCAL_TEST_REDIS === "true") {
    localTestAdapterRef = new LocalTestRedisAdapter();
    cachedStore = localTestAdapterRef;
    return cachedStore;
  }

  cachedStore = new FailClosedLiveStateStore();
  return cachedStore;
}

export function __getLocalTestRedisAdapter(): LocalTestRedisAdapter | null {
  if (process.env.VERCEL_ENV || process.env.NODE_ENV === "production") return null;
  getLiveStateStore();
  return localTestAdapterRef;
}

export function __resetLiveStateStoreForTest(): void {
  if (process.env.VERCEL_ENV || process.env.NODE_ENV === "production") return;
  cachedStore = null;
  localTestAdapterRef = null;
}
