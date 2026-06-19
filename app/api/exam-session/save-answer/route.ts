import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { saveAnswerToRedis, getSessionEndTime } from '@/lib/redis'
import { SaveAnswerSchema } from '@/lib/validations'
import { prisma } from '@/lib/prisma'

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['student'])
    const body = await req.json()
    const parsed = SaveAnswerSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { sessionId, questionId, answer } = parsed.data

    // Verify session belongs to user and is not expired/submitted
    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      select: { userId: true, isSubmitted: true, examId: true },
    })

    if (!session || session.userId !== user.sub) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    if (session.isSubmitted) {
      return NextResponse.json({ error: 'Exam already submitted' }, { status: 403 })
    }

    // Server-authoritative time check
    const endTime = await getSessionEndTime(sessionId)
    if (endTime && Date.now() > endTime) {
      return NextResponse.json({ error: 'Exam time has expired' }, { status: 403 })
    }

    // Phase 1: Write to Redis immediately (~1ms)
    await saveAnswerToRedis(sessionId, questionId, answer)

    return NextResponse.json({ saved: true, timestamp: Date.now() })
  } catch (err) {
        console.error('[POST /api/exam-session/save-answer]', err)
    if (err instanceof Error && err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
