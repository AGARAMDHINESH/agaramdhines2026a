// ============================================================================
// AGARAM DHINES EDU GAMES — ATOMIC UPSTASH REDIS LUA SCRIPTS (PHASE 3A)
// ============================================================================
// Guarantees:
// 1. Atomic global 100-student concurrent cap across ALL live sessions combined.
// 2. 180-second grace lease (renewed by 30s heartbeats & reconnects) without
//    consuming extra slots on page reloads or duplicate tabs.
// 3. Atomic two-phase per-question answer lock:
//    PENDING_WRITE (15s TTL) -> COMMITTED (6h TTL) ONLY after Firestore confirms.
// ============================================================================

export const LIVE_REDIS_KEYS = {
  globalActiveStudents: "edu:live:global:active_students",
  sessionActiveStudents: (sessionId: string) => `edu:live:session:${sessionId}:active_students`,
  sessionMeta: (sessionId: string) => `edu:live:session:${sessionId}:meta`,
  sessionCodeMap: (joinCode: string) => `edu:live:code:${joinCode}`,
  sessionEvents: (sessionId: string) => `edu:live:session:${sessionId}:events`,
  sessionEventSeq: (sessionId: string) => `edu:live:session:${sessionId}:event_seq`,
  sessionAnswerKeys: (sessionId: string) => `edu:live:session:${sessionId}:keys`,
  sessionParticipants: (sessionId: string) => `edu:live:session:${sessionId}:participants`,
  answerLock: (sessionId: string, studentId: string, qIdx: number) =>
    `edu:live:ans:${sessionId}:${studentId}:${qIdx}`,
  streamTicket: (ticketId: string) => `edu:live:ticket:${ticketId}`,
} as const;

export const LIVE_CONSTANTS = {
  DEFAULT_GLOBAL_MAX_STUDENTS: 100,
  LEASE_GRACE_MS: 180_000, // 180 seconds reconnection grace window
  HEARTBEAT_INTERVAL_MS: 30_000, // 30 seconds recommended client heartbeat
  PENDING_ANSWER_LOCK_TTL_MS: 15_000, // 15s lock while Firestore write is in flight
  COMMITTED_ANSWER_TTL_MS: 6 * 60 * 60 * 1000, // 6 hours
  SESSION_DATA_TTL_SEC: 6 * 60 * 60, // 6 hours
  STREAM_TICKET_TTL_SEC: 30, // 30 seconds single-use SSE stream ticket
  SSE_RECYCLE_MS: 225_000, // 225s graceful recycle (safely below Vercel Hobby 300s hard cap)
  SSE_KEEPALIVE_MS: 20_000, // 20s heartbeat comment
  EVENT_LOG_MAX_LEN: 400, // bounded recent event ring per session
} as const;

/**
 * KEYS[1] = global active students ZSET
 * KEYS[2] = session active students ZSET
 * ARGV[1] = member ("${sessionId}:${studentId}")
 * ARGV[2] = nowMs
 * ARGV[3] = expiresAtMs (nowMs + 180000)
 * ARGV[4] = globalMax (100)
 * ARGV[5] = sessionMax
 * ARGV[6] = sessionKeyTtlMs (21600000)
 *
 * Returns: [status, globalCount, sessionCount]
 * status in { "ADMITTED", "RECONNECTED", "GLOBAL_CAPACITY_FULL", "SESSION_FULL" }
 */
export const ADMIT_STUDENT_LUA = `
local globalKey = KEYS[1]
local sessionKey = KEYS[2]
local member = ARGV[1]
local nowMs = tonumber(ARGV[2])
local expiresAtMs = tonumber(ARGV[3])
local globalMax = tonumber(ARGV[4])
local sessionMax = tonumber(ARGV[5])
local sessionTtlMs = tonumber(ARGV[6])

redis.call("ZREMRANGEBYSCORE", globalKey, "-inf", nowMs)
redis.call("ZREMRANGEBYSCORE", sessionKey, "-inf", nowMs)

local existing = redis.call("ZSCORE", globalKey, member)
if existing then
  redis.call("ZADD", globalKey, expiresAtMs, member)
  redis.call("ZADD", sessionKey, expiresAtMs, member)
  redis.call("PEXPIRE", sessionKey, sessionTtlMs)
  local gCount = redis.call("ZCARD", globalKey)
  local sCount = redis.call("ZCARD", sessionKey)
  return {"RECONNECTED", gCount, sCount}
end

local gCount = redis.call("ZCARD", globalKey)
local sCount = redis.call("ZCARD", sessionKey)

if gCount >= globalMax then
  return {"GLOBAL_CAPACITY_FULL", gCount, sCount}
end

if sCount >= sessionMax then
  return {"SESSION_FULL", gCount, sCount}
end

redis.call("ZADD", globalKey, expiresAtMs, member)
redis.call("ZADD", sessionKey, expiresAtMs, member)
redis.call("PEXPIRE", sessionKey, sessionTtlMs)

return {"ADMITTED", gCount + 1, sCount + 1}
`;

/**
 * KEYS[1] = global ZSET, KEYS[2] = session ZSET
 * ARGV[1] = member, ARGV[2] = nowMs, ARGV[3] = expiresAtMs, ARGV[4] = globalMax, ARGV[5] = sessionMax, ARGV[6] = sessionTtlMs
 * Refreshes an active lease, or re-admits if lease expired and capacity permits.
 */
export const HEARTBEAT_STUDENT_LUA = ADMIT_STUDENT_LUA;

/**
 * KEYS[1] = global ZSET, KEYS[2] = session ZSET
 * ARGV[1] = member, ARGV[2] = nowMs
 * Returns: [removed, globalCount, sessionCount]
 */
export const RELEASE_STUDENT_LUA = `
local globalKey = KEYS[1]
local sessionKey = KEYS[2]
local member = ARGV[1]
local nowMs = tonumber(ARGV[2])

redis.call("ZREMRANGEBYSCORE", globalKey, "-inf", nowMs)
redis.call("ZREMRANGEBYSCORE", sessionKey, "-inf", nowMs)
local remG = redis.call("ZREM", globalKey, member)
redis.call("ZREM", sessionKey, member)

return {remG, redis.call("ZCARD", globalKey), redis.call("ZCARD", sessionKey)}
`;

/**
 * KEYS[1] = global ZSET, KEYS[2] = session ZSET
 * ARGV[1] = nowMs
 * Atomically releases ALL student slots belonging to an ended session.
 * Returns: [releasedCount, remainingGlobalCount]
 */
export const RELEASE_SESSION_LUA = `
local globalKey = KEYS[1]
local sessionKey = KEYS[2]
local nowMs = tonumber(ARGV[1])

redis.call("ZREMRANGEBYSCORE", globalKey, "-inf", nowMs)
local members = redis.call("ZRANGE", sessionKey, 0, -1)
local released = 0
for i = 1, #members do
  released = released + redis.call("ZREM", globalKey, members[i])
end
redis.call("DEL", sessionKey)

return {released, redis.call("ZCARD", globalKey)}
`;

/**
 * KEYS[1] = global ZSET, KEYS[2] = session ZSET
 * ARGV[1] = nowMs, ARGV[2] = inactiveThresholdScoreMs
 * Teacher "Release Offline Slots": removes members whose lease expires at or before
 * inactiveThresholdScoreMs (e.g., no heartbeat for >= 60s).
 * Returns: [releasedCount, remainingGlobalCount, remainingSessionCount]
 */
export const RELEASE_OFFLINE_LUA = `
local globalKey = KEYS[1]
local sessionKey = KEYS[2]
local nowMs = tonumber(ARGV[1])
local thresholdMs = tonumber(ARGV[2])

redis.call("ZREMRANGEBYSCORE", globalKey, "-inf", nowMs)
local stale = redis.call("ZRANGEBYSCORE", sessionKey, "-inf", thresholdMs)
local released = 0
for i = 1, #stale do
  released = released + redis.call("ZREM", globalKey, stale[i])
  redis.call("ZREM", sessionKey, stale[i])
end

return {released, redis.call("ZCARD", globalKey), redis.call("ZCARD", sessionKey)}
`;

/**
 * KEYS[1] = answer lock key
 * ARGV[1] = pendingValue ("PENDING_WRITE:<submissionId>")
 * ARGV[2] = pendingTtlMs (15000)
 * Returns: [state, existingPayload]
 * state in { "ACQUIRED", "COMMITTED", "IN_FLIGHT" }
 */
export const ACQUIRE_ANSWER_LOCK_LUA = `
local key = KEYS[1]
local pendingVal = ARGV[1]
local ttlMs = tonumber(ARGV[2])

local existing = redis.call("GET", key)
if existing then
  if string.sub(existing, 1, 10) == "COMMITTED:" then
    return {"COMMITTED", string.sub(existing, 11)}
  end
  return {"IN_FLIGHT", existing}
end

redis.call("SET", key, pendingVal, "PX", ttlMs, "NX")
return {"ACQUIRED", ""}
`;

/**
 * KEYS[1] = answer lock key
 * ARGV[1] = committedPayload ("COMMITTED:<json>")
 * ARGV[2] = committedTtlMs
 */
export const COMMIT_ANSWER_LUA = `
redis.call("SET", KEYS[1], ARGV[1], "PX", tonumber(ARGV[2]))
return "OK"
`;

/**
 * KEYS[1] = answer lock key
 * ARGV[1] = expectedPendingValue ("PENDING_WRITE:<submissionId>")
 * Safely rolls back ONLY our own pending write lock (never deletes COMMITTED).
 */
export const ROLLBACK_ANSWER_LOCK_LUA = `
local existing = redis.call("GET", KEYS[1])
if existing == ARGV[1] then
  redis.call("DEL", KEYS[1])
  return 1
end
return 0
`;

/**
 * KEYS[1] = ticket key
 * Single-use atomic GET + DEL for 30s SSE stream tickets.
 */
export const CONSUME_STREAM_TICKET_LUA = `
local val = redis.call("GET", KEYS[1])
if not val then
  return ""
end
redis.call("DEL", KEYS[1])
return val
`;
