import Redis from 'ioredis'

const globalForRedis = globalThis as unknown as { redis: Redis | undefined }

function createRedisClient(): Redis {
  const url = process.env.REDIS_URL
  if (!url) throw new Error('[Redis] REDIS_URL is not set in environment variables')

  const client = new Redis(url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: false,
    lazyConnect: true,
    // Upstash requires TLS — ioredis handles rediss:// automatically
    // If using local Redis, use redis:// instead of rediss://
  })

  client.on('error', (err) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[Redis] Connection error:', err.message)
    }
  })

  client.on('connect', () => {
    console.log('[Redis] Connected')
  })

  return client
}

// Singleton: reuse across hot-reloads in dev, fresh in prod
export const redis: Redis =
  globalForRedis.redis ?? createRedisClient()

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis
}

// ─── Key Factories ─────────────────────────────────────────────────────────────

export const ANSWER_KEY      = (sessionId: string) => `session:${sessionId}:answers`
export const TIMER_KEY       = (sessionId: string) => `session:${sessionId}:timer`
export const RATE_LIMIT_KEY  = (ip: string)        => `rate:login:${ip}`
export const SESSION_CACHE_KEY = (userId: string)  => `user:${userId}:session`

// ─── Session Answer Helpers ────────────────────────────────────────────────────

export async function saveAnswerToRedis(
  sessionId: string,
  questionId: string,
  answer: string
): Promise<void> {
  const key = ANSWER_KEY(sessionId)
  await redis.hset(key, questionId, answer)
  await redis.expire(key, 60 * 60 * 5) // 5h TTL — covers longest possible exam
}

export async function getAnswersFromRedis(
  sessionId: string
): Promise<Record<string, string>> {
  return (await redis.hgetall(ANSWER_KEY(sessionId))) ?? {}
}

export async function deleteSessionData(sessionId: string): Promise<void> {
  await redis.del(ANSWER_KEY(sessionId))
  await redis.del(TIMER_KEY(sessionId))
}

// ─── Session Timer Helpers ─────────────────────────────────────────────────────

export async function setSessionTimer(
  sessionId: string,
  endTimestamp: number
): Promise<void> {
  await redis.set(TIMER_KEY(sessionId), endTimestamp.toString(), 'EX', 60 * 60 * 5)
}

export async function getSessionEndTime(
  sessionId: string
): Promise<number | null> {
  const val = await redis.get(TIMER_KEY(sessionId))
  return val ? parseInt(val, 10) : null
}

// ─── Rate Limiting ─────────────────────────────────────────────────────────────

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  const current = await redis.incr(key)
  if (current === 1) {
    await redis.expire(key, windowSeconds)
  }
  return {
    allowed: current <= limit,
    remaining: Math.max(0, limit - current),
  }
}

export default redis