import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

const CancelSchema = z.object({
  reason: z.string().min(5, 'Reason is required').max(500),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const body = await req.json()
    const parsed = CancelSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const { reason } = parsed.data
    const { id } = await params

    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { status: true },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    if (exam.status === 'cancelled') {
      return NextResponse.json({ error: 'Exam is already cancelled' }, { status: 400 })
    }

    // Force-submit all active sessions
    const activeSessions = await prisma.examSession.findMany({
      where: { examId: id, isSubmitted: false },
      select: { id: true },
    })

    await prisma.$transaction([
      // Cancel all active sessions
      prisma.examSession.updateMany({
        where: { examId: id, isSubmitted: false },
        data: { isSubmitted: true, endTime: new Date(), submitTrigger: 'force_admin' },
      }),
      // Void all results
      prisma.result.updateMany({
        where: { examId: id },
        data: { isVoided: true },
      }),
      // Cancel the exam
      prisma.exam.update({
        where: { id },
        data: { status: 'cancelled', updatedAt: new Date() },
      }),
    ])

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'cancel_exam',
        resource: 'Exam',
        resourceId: id,
        metadata: { reason, affectedSessions: activeSessions.length },
      },
    })

    // TODO: fire cancellation notifications synchronously (highest priority)
    // await sendCancellationNotifications(params.id, reason)

    return NextResponse.json({
      success: true,
      affectedSessions: activeSessions.length,
    })
  } catch (err) {
    console.error('[POST /api/exams/[id]/cancel]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
