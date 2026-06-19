import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { redis } from '@/lib/redis'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, { params }: { params: Promise<{ examId: string }> }) {
  try {
    const { examId } = await params
    const user = await requireRole(['admin', 'invigilator', 'super_admin'])

    const exam = await prisma.exam.findUnique({
      where: { examId, organizationId: user.orgId },
      select: { id: true, status: true },
    })

    if (!exam) {
      return new Response('Exam not found', { status: 404 })
    }

    const encoder = new TextEncoder()

    const stream = new ReadableStream({
      async start(controller) {
        const send = (data: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        }

        const poll = async () => {
          try {
            const sessions = await prisma.examSession.findMany({
              where: { examId, isSubmitted: false },
              include: {
                user: { select: { id: true, fullName: true, studentId: true } },
                answers: { select: { id: true } },
              },
            })

            const sessionData = await Promise.all(
              sessions.map(async (s) => {
                const timerKey = `session:${s.id}:timer`
                const endTime = await redis.get(timerKey)
                const remainingSeconds = endTime
                  ? Math.max(0, Math.floor((parseInt(endTime, 10) - Date.now()) / 1000))
                  : null

                return {
                  sessionId: s.id,
                  userId: s.user.id,
                  name: s.user.fullName,
                  studentId: s.user.studentId,
                  answeredCount: s.answers.length,
                  tabSwitchCount: s.tabSwitchCount,
                  violations: s.violations,
                  remainingSeconds,
                  ipAddress: s.ipAddress,
                  lastHeartbeat: s.updatedAt,
                }
              })
            )

            send({ type: 'sessions_update', sessions: sessionData })
          } catch (err) {
            console.error('[SSE poll error]', err)
          }
        }

        // Send initial data immediately
        await poll()

        // Poll every 5 seconds
        const interval = setInterval(poll, 5000)

        // Cleanup on disconnect
        req.signal.addEventListener('abort', () => {
          clearInterval(interval)
          controller.close()
        })
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (err) {
    console.error('[GET /api/admin/live/[examId]]', err)
    return new Response('Internal server error', { status: 500 })
  }
}
