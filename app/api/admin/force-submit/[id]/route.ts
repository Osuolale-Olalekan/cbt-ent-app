import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { getAnswersFromRedis, deleteSessionData } from '@/lib/redis'
import { gradeExamSession, computeRankings } from '@/lib/grading'
import { emitForceSubmit, emitStudentSubmitted } from '@/lib/socket'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const user = await requireRole(['admin', 'invigilator', 'super_admin'])

    const session = await prisma.examSession.findUnique({
      where: { id },
      include: {
        exam: { select: { organizationId: true } },
        user: { select: { fullName: true } },
      },
    })

    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    if (session.exam.organizationId !== user.orgId && user.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    if (session.isSubmitted) {
      return NextResponse.json({ error: 'Session already submitted' }, { status: 400 })
    }

    // Flush Redis answers to DB
    const redisAnswers = await getAnswersFromRedis(id)
    if (Object.keys(redisAnswers).length > 0) {
      await prisma.$transaction(
        Object.entries(redisAnswers).map(([questionId, answer]) =>
          prisma.answer.upsert({
            where: { sessionId_questionId: { sessionId: id, questionId } },
            create: { sessionId: id, questionId, userId: session.userId, answer },
            update: { answer },
          })
        )
      )
    }

    await prisma.examSession.update({
      where: { id },
      data: { isSubmitted: true, endTime: new Date(), submitTrigger: 'force_admin' },
    })

    await gradeExamSession(id)
    await computeRankings(session.examId)
    await deleteSessionData(id)

    // FIX: Emit Socket.io event to the student's browser so the exam page reacts
    emitForceSubmit(session.examId, id, 'Submitted by invigilator', user.sub)

    // Notify admin room that student was submitted
    emitStudentSubmitted(session.examId, session.userId, session.user.fullName, 'force_admin')

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'force_submit_session',
        resource: 'ExamSession',
        resourceId: id,
        metadata: { studentName: session.user.fullName },
      },
    })

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[POST /api/admin/force-submit/[id]]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
