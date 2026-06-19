import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { getAnswersFromRedis, deleteSessionData } from '@/lib/redis'
import { gradeExamSession, computeRankings } from '@/lib/grading'
import { enqueueNotification } from '@/lib/queue'
import { SubmitExamSchema } from '@/lib/validations'

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['student'])
    const body = await req.json()
    const parsed = SubmitExamSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { sessionId } = parsed.data

    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      select: {
        userId: true,
        examId: true,
        isSubmitted: true,
        exam: {
          select: {
            organizationId: true,
            settings: true,
          },
        },
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }
    if (session.userId !== user.sub) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (session.isSubmitted) {
      // Idempotent — return existing result
      const existing = await prisma.result.findFirst({
        where: { sessionId },
        select: { id: true, score: true, percentage: true, grade: true, gradingStatus: true },
      })
      return NextResponse.json({ success: true, result: existing })
    }

    // 1. Force-flush all Redis answers to PostgreSQL synchronously
    const redisAnswers = await getAnswersFromRedis(sessionId)
    if (Object.keys(redisAnswers).length > 0) {
      await prisma.$transaction(
        Object.entries(redisAnswers).map(([questionId, answer]) =>
          prisma.answer.upsert({
            where: { sessionId_questionId: { sessionId, questionId } },
            create: { sessionId, questionId, userId: user.sub, answer },
            update: { answer },
          })
        )
      )
    }

    // 2. Mark session submitted
    await prisma.examSession.update({
      where: { id: sessionId },
      data: { isSubmitted: true, endTime: new Date(), submitTrigger: 'manual' },
    })

    // 3. Grade synchronously for MCQ (fast). Theory → partial status.
    const gradingResult = await gradeExamSession(sessionId)

    // 4. Compute rankings
    await computeRankings(session.examId)

    // 5. Clean Redis
    await deleteSessionData(sessionId)

    // 6. FIX: Fetch the actual result record so we can return its ID
    const result = await prisma.result.findFirst({
      where: { sessionId },
      select: { id: true, score: true, percentage: true, grade: true, gradingStatus: true },
    })

    // 7. Notify student if results are set to release immediately
    const settings = session.exam.settings as Record<string, unknown>
    if (settings.resultReleaseMode === 'immediate' && result) {
      await enqueueNotification({
        type: 'result_released',
        userId: user.sub,
        examId: session.examId,
        organizationId: session.exam.organizationId,
        metadata: { resultId: result.id, grade: gradingResult.grade, percentage: gradingResult.percentage },
      }).catch(() => {}) // non-fatal
    }

    return NextResponse.json({
      success: true,
      result: result ?? {
        id: null,
        score: gradingResult.score,
        percentage: gradingResult.percentage,
        grade: gradingResult.grade,
        gradingStatus: gradingResult.gradingStatus,
      },
    })
  } catch (err) {
    console.error('[POST /api/exam-session/submit]', err)
    if (err instanceof Error && err.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
