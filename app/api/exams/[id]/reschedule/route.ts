import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { RescheduleExamSchema } from '@/lib/validations'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const body = await req.json()
    const parsed = RescheduleExamSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { newStartTime, newEndTime, reason } = parsed.data
    const { id } = await params
    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { startTime: true, endTime: true, status: true, rescheduleHistory: true },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    if (exam.status === 'cancelled') {
      return NextResponse.json({ error: 'Cannot reschedule a cancelled exam' }, { status: 400 })
    }

    // Block reschedule if any active sessions exist
    const activeSessions = await prisma.examSession.count({
      where: { examId: id, isSubmitted: false },
    })
    if (activeSessions > 0) {
      return NextResponse.json(
        { error: `Cannot reschedule: ${activeSessions} student(s) are currently in an active session` },
        { status: 409 }
      )
    }

    const historyEntry = {
      previousStart: exam.startTime?.toISOString() ?? null,
      previousEnd: exam.endTime?.toISOString() ?? null,
      newStart: newStartTime,
      newEnd: newEndTime,
      reason,
      changedBy: user.sub,
      changedAt: new Date().toISOString(),
    }

    const updated = await prisma.exam.update({
      where: { id },
      data: {
        startTime: new Date(newStartTime),
        endTime: new Date(newEndTime),
        status: 'scheduled',
        rescheduleHistory: {
          push: historyEntry,
        },
        updatedAt: new Date(),
      },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'reschedule_exam',
        resource: 'Exam',
        resourceId: id,
        metadata: historyEntry,
      },
    })

    // TODO: trigger notification job to enrolled students
    // await notificationQueue.add('exam_rescheduled', { examId: params.id, historyEntry })

    return NextResponse.json({ exam: updated, historyEntry })
  } catch (err) {
    console.error('[POST /api/exams/[id]/reschedule]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
