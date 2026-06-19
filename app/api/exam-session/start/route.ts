import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { setSessionTimer, getSessionEndTime } from '@/lib/redis'
import { enqueueFlushAnswers } from '@/lib/queue'
import { StartSessionSchema } from '@/lib/validations'
import { getDeviceType } from '@/lib/device'

// Deterministic seeded shuffle — same seed always produces same order
function seededShuffle<T>(arr: T[], seed: string): T[] {
  const result = [...arr]
  let h = 0
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0
  }
  for (let i = result.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) | 0
    const j = Math.abs(h) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['student'])
    const body = await req.json()
    const parsed = StartSessionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { examId, deviceFingerprint, userAgent: clientUA } = parsed.data
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? req.headers.get('x-real-ip')
      ?? '127.0.0.1'
    const userAgent = clientUA ?? req.headers.get('user-agent') ?? ''

    // Block mobile devices
    if (getDeviceType(userAgent) === 'mobile') {
      return NextResponse.json(
        { error: 'Exams must be taken on a desktop or laptop computer.' },
        { status: 403 }
      )
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId, organizationId: user.orgId },
      include: {
        questions: {
          orderBy: { orderIndex: 'asc' },
          select: {
            id: true, type: true, question: true,
            options: true, marks: true, difficulty: true,
            mediaUrl: true, orderIndex: true,
            // correctAnswer intentionally excluded from client payload
          },
        },
        enrollments: {
          where: { userId: user.sub },
          select: { id: true },
        },
      },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    if (exam.status !== 'active') {
      return NextResponse.json({ error: 'This exam is not currently active' }, { status: 403 })
    }
    if (exam.enrollments.length === 0) {
      return NextResponse.json({ error: 'You are not enrolled in this exam' }, { status: 403 })
    }

    // Check IP whitelist
    if (exam.allowedIps.length > 0 && !exam.allowedIps.includes(ip)) {
      return NextResponse.json(
        { error: 'Access denied: your IP address is not permitted for this exam' },
        { status: 403 }
      )
    }

    // Recovery: return existing active session
    const existingSession = await prisma.examSession.findFirst({
      where: { userId: user.sub, examId, isSubmitted: false },
    })

    if (existingSession) {
      const endTime = await getSessionEndTime(existingSession.id)
      const remainingSeconds = endTime
        ? Math.max(0, Math.floor((endTime - Date.now()) / 1000))
        : exam.duration * 60

      // Still return questions for recovery
      const settings = exam.settings as Record<string, unknown>
      let questions = exam.questions as unknown[]
      if (settings.randomizeQuestions) questions = seededShuffle(questions, existingSession.id)
      if (settings.randomizeOptions) {
        questions = (questions as Array<Record<string, unknown>>).map((q) => {
          if (!q.options) return q
          return { ...q, options: seededShuffle(q.options, `${existingSession.id}:${q.id}`) }
        })
      }

      return NextResponse.json({
        sessionId:       existingSession.id,
        remainingSeconds,
        endTimestamp:    endTime,
        examTitle:       exam.title,
        totalMarks:      exam.totalMarks,
        proctoringLevel: exam.proctoringLevel,
        questions,
        settings: { allowReview: (settings.allowReview ?? true) as boolean },
        isRecovery: true,
      })
    }

    // Check max attempts
    const settings = exam.settings as Record<string, unknown>
    const maxAttempts = (settings.maxAttempts as number) ?? 1
    const completedAttempts = await prisma.examSession.count({
      where: { userId: user.sub, examId, isSubmitted: true },
    })
    if (completedAttempts >= maxAttempts) {
      return NextResponse.json(
        { error: `Maximum attempts (${maxAttempts}) reached for this exam` },
        { status: 403 }
      )
    }

    // Create new session
    const session = await prisma.examSession.create({
      data: {
        userId: user.sub,
        examId,
        attemptNumber: completedAttempts + 1,
        ipAddress: ip,
        deviceFingerprint,
        userAgent,
      },
    })

    // Set server-authoritative timer in Redis
    const endTimestamp = Date.now() + exam.duration * 60 * 1000
    await setSessionTimer(session.id, endTimestamp)

    // FIX: Schedule the 30-second Redis→PostgreSQL answer flush job
    await enqueueFlushAnswers(session.id, user.sub).catch(() => {
      // Non-fatal — answers are also flushed synchronously on submit
      console.warn('[exam-session/start] Failed to schedule flush job for session', session.id)
    })

    // Shuffle questions and options
    let questions = exam.questions as unknown[]
    if (settings.randomizeQuestions) questions = seededShuffle(questions, session.id)
    if (settings.randomizeOptions) {
      questions = (questions as Array<Record<string, unknown>>).map((q) => {
        if (!q.options) return q
        return { ...q, options: seededShuffle(q.options, `${session.id}:${q.id}`) }
      })
    }

    return NextResponse.json({
      sessionId:       session.id,
      remainingSeconds: exam.duration * 60,
      endTimestamp,
      examTitle:       exam.title,
      totalMarks:      exam.totalMarks,
      proctoringLevel: exam.proctoringLevel,
      questions,
      settings: { allowReview: (settings.allowReview ?? true) as boolean },
      isRecovery: false,
    })
  } catch (err) {
    console.error('[POST /api/exam-session/start]', err)
    if (err instanceof Error && err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
