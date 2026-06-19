/**
 * Socket.io real-time layer
 * Events spec from docs Section 11.1
 *
 * Rooms:
 *   exam:{examId}:student:{userId}  — joined by the student
 *   exam:{examId}:admin             — joined by admins/invigilators
 *
 * Usage: call initSocketServer(httpServer) once when the custom server starts.
 * For Vercel / serverless, fall back to SSE polling (see /api/admin/live).
 */

import type { Server as HTTPServer } from 'http'
import { Server, Socket } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { createClient } from 'redis'

// ─── Event type definitions ──────────────────────────────────────────────────

// Client → Server
export interface ClientToServerEvents {
  'answer:save': (payload: {
    questionId: string
    answer: string
    sessionId: string
  }) => void

  'violation:report': (payload: {
    type: string
    evidence?: string
    sessionId: string
    severity: 'warning' | 'critical'
  }) => void

  'heartbeat': (payload: {
    sessionId: string
    timestamp: number
    answeredCount: number
  }) => void

  'join:exam': (payload: {
    examId: string
    sessionId: string
    role: 'student' | 'admin' | 'invigilator'
  }) => void
}

// Server → Client
export interface ServerToClientEvents {
  'timer:sync': (payload: {
    remainingSeconds: number
    serverTime: number
  }) => void

  'warning:issued': (payload: {
    message: string
    violationCount: number
    level: 'warning' | 'critical'
  }) => void

  'exam:force_submit': (payload: {
    reason: string
    triggeredBy: string
  }) => void

  'student:status': (payload: {
    userId: string
    name: string
    answeredCount: number
    violations: unknown[]
    lastHeartbeat: number
  }) => void

  'alert:violation': (payload: {
    userId: string
    name: string
    type: string
    timestamp: string
    severity: 'warning' | 'critical'
  }) => void

  'student:submitted': (payload: {
    userId: string
    name: string
    submittedAt: string
    trigger: string
  }) => void

  'time:extended': (payload: {
    extraMinutes: number
    newEndTimestamp: number
    grantedBy: string
  }) => void
}

// ─── Global singleton ────────────────────────────────────────────────────────

let io: Server<ClientToServerEvents, ServerToClientEvents> | null = null

export function getIO(): Server<ClientToServerEvents, ServerToClientEvents> | null {
  return io
}

// ─── Initialize server (call from custom Next.js server) ─────────────────────

export async function initSocketServer(
  httpServer: HTTPServer
): Promise<Server<ClientToServerEvents, ServerToClientEvents>> {
  if (io) return io

  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379'

  const pubClient = createClient({ url: redisUrl })
  const subClient = pubClient.duplicate()

  await Promise.all([pubClient.connect(), subClient.connect()])

  io = new Server(httpServer, {
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
      credentials: true,
    },
    adapter: createAdapter(pubClient, subClient),
    transports: ['websocket', 'polling'],
  })

  io.on('connection', (socket) => {
    handleConnection(socket)
  })

  console.log('[Socket.io] Server initialized with Redis adapter')
  return io
}

// ─── Connection handler ──────────────────────────────────────────────────────

function handleConnection(
  socket: Socket<ClientToServerEvents, ServerToClientEvents>
) {
  // Join exam room
  socket.on('join:exam', async ({ examId, sessionId, role }) => {
    const room =
      role === 'student'
        ? `exam:${examId}:student:${sessionId}`
        : `exam:${examId}:admin`

    socket.join(room)
    socket.join(`exam:${examId}:admin`) // all roles can receive admin events for force-submit

    if (role === 'admin' || role === 'invigilator') {
      socket.join(`exam:${examId}:admin`)
    }

    console.log(`[Socket.io] ${role} joined room ${room}`)
  })

  // Answer save — relay to answer sync service (or handle directly)
  socket.on('answer:save', async ({ questionId, answer, sessionId }) => {
    try {
      const { saveAnswerToRedis } = await import('./redis')
      await saveAnswerToRedis(sessionId, questionId, answer)
    } catch (err) {
      console.error('[Socket.io] answer:save error', err)
    }
  })

  // Violation report
  socket.on('violation:report', async ({ type, evidence, sessionId, severity }) => {
    try {
      const { prisma } = await import('./prisma')

      const session = await prisma.examSession.findUnique({
        where: { id: sessionId },
        select: {
          userId: true,
          examId: true,
          tabSwitchCount: true,
          user: { select: { fullName: true } },
        },
      })

      if (!session) return

      const violation = {
        type,
        severity,
        timestamp: new Date().toISOString(),
        evidenceUrl: evidence ?? null,
      }

      const updateData: Record<string, unknown> = {
        violations: { push: violation },
      }

      let autoSubmit = false

      if (type === 'tab_switch') {
        const newCount = session.tabSwitchCount + 1
        updateData.tabSwitchCount = newCount

        if (newCount >= 3) {
          autoSubmit = true
          updateData.isSubmitted = true
          updateData.endTime = new Date()
          updateData.submitTrigger = 'tab_limit'
        }
      }

      await prisma.examSession.update({
        where: { id: sessionId },
        data: updateData as Parameters<typeof prisma.examSession.update>[0]['data'],
      })

      // Notify admin room
      if (io) {
        io.to(`exam:${session.examId}:admin`).emit('alert:violation', {
          userId: session.userId,
          name: session.user.fullName,
          type,
          timestamp: violation.timestamp,
          severity,
        })
      }

      // Auto-submit — push force_submit to the student's room
      if (autoSubmit && io) {
        io.to(`exam:${session.examId}:student:${sessionId}`).emit('exam:force_submit', {
          reason: 'Too many tab switches',
          triggeredBy: 'system',
        })
      }
    } catch (err) {
      console.error('[Socket.io] violation:report error', err)
    }
  })

  // Heartbeat — update session last-seen
  socket.on('heartbeat', async ({ sessionId, answeredCount }) => {
    try {
      const { prisma } = await import('./prisma')
      const session = await prisma.examSession.findUnique({
        where: { id: sessionId },
        select: {
          userId: true,
          examId: true,
          user: { select: { fullName: true } },
        },
      })

      if (!session) return

      // Broadcast status to admin room
      if (io) {
        io.to(`exam:${session.examId}:admin`).emit('student:status', {
          userId: session.userId,
          name: session.user.fullName,
          answeredCount,
          violations: [],
          lastHeartbeat: Date.now(),
        })
      }
    } catch (err) {
      console.error('[Socket.io] heartbeat error', err)
    }
  })

  socket.on('disconnect', () => {
    console.log(`[Socket.io] Client disconnected: ${socket.id}`)
  })
}

// ─── Emit helpers (call from API routes) ─────────────────────────────────────

export function emitTimerSync(
  examId: string,
  sessionId: string,
  remainingSeconds: number
): void {
  io?.to(`exam:${examId}:student:${sessionId}`).emit('timer:sync', {
    remainingSeconds,
    serverTime: Date.now(),
  })
}

export function emitForceSubmit(
  examId: string,
  sessionId: string,
  reason: string,
  triggeredBy: string
): void {
  io?.to(`exam:${examId}:student:${sessionId}`).emit('exam:force_submit', {
    reason,
    triggeredBy,
  })
}

export function emitWarning(
  examId: string,
  sessionId: string,
  message: string,
  violationCount: number,
  level: 'warning' | 'critical'
): void {
  io?.to(`exam:${examId}:student:${sessionId}`).emit('warning:issued', {
    message,
    violationCount,
    level,
  })
}

export function emitTimeExtended(
  examId: string,
  sessionId: string,
  extraMinutes: number,
  newEndTimestamp: number,
  grantedBy: string
): void {
  io?.to(`exam:${examId}:student:${sessionId}`).emit('time:extended', {
    extraMinutes,
    newEndTimestamp,
    grantedBy,
  })
}

export function emitStudentSubmitted(
  examId: string,
  userId: string,
  name: string,
  trigger: string
): void {
  io?.to(`exam:${examId}:admin`).emit('student:submitted', {
    userId,
    name,
    submittedAt: new Date().toISOString(),
    trigger,
  })
}
