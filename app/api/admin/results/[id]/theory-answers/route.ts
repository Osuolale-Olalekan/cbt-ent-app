import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const user = await requireRole(['admin', 'examiner', 'super_admin'])

    const result = await prisma.result.findUnique({
      where: { id },
      include: {
        exam: { select: { organizationId: true } },
        session: { select: { startTime: true, endTime: true } },
        user: { select: { fullName: true, studentId: true } },
      },
    })

    if (!result) return NextResponse.json({ error: 'Result not found' }, { status: 404 })
    if (result.exam.organizationId !== user.orgId && user.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const answers = await prisma.answer.findMany({
      where: {
        sessionId: result.sessionId,
        question: { type: { in: ['theory', 'audio'] } },
      },
      include: {
        question: {
          select: {
            id: true, question: true, marks: true,
            correctAnswer: true, explanation: true,
          },
        },
      },
      orderBy: { question: { orderIndex: 'asc' } },
    })

    return NextResponse.json({
      answers: answers.map((a) => ({
        id:           a.id,
        answer:       a.answer,
        marksAwarded: a.marksAwarded,
        question:     a.question,
        user:         result.user,
        session: {
          startTime: result.session.startTime,
          endTime:   result.session.endTime,
        },
      })),
    })
  } catch (err) {
    console.error('[GET /api/admin/results/[id]/theory-answers]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
