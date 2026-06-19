import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

const GradeWithDoubleMarkSchema = z.object({
  answerId:     z.string().cuid(),
  marksAwarded: z.number().int().min(0),
  feedback:     z.string().optional(),
  rubricItems:  z.array(z.object({
    criterionId: z.string(),
    marks:       z.number().int().min(0),
  })).optional(),
  isDoubleMarkFlag: z.boolean().optional(), // flag for second-examiner review
})

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }  // id = resultId
) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = GradeWithDoubleMarkSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { answerId, marksAwarded, feedback, rubricItems, isDoubleMarkFlag } = parsed.data

    const answer = await prisma.answer.findUnique({
      where: { id: answerId },
      include: {
        question: { select: { marks: true, type: true } },
        session: {
          select: {
            examId: true,
            userId: true,
            exam: { select: { organizationId: true } },
          },
        },
      },
    })

    if (!answer) return NextResponse.json({ error: 'Answer not found' }, { status: 404 })

    // Org isolation
    if (answer.session.exam.organizationId !== user.orgId && user.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Validate marks don't exceed question max
    if (marksAwarded > answer.question.marks) {
      return NextResponse.json(
        { error: `Cannot award ${marksAwarded} marks — question maximum is ${answer.question.marks}` },
        { status: 400 }
      )
    }

    // Update the answer record
    await prisma.answer.update({
      where: { id: answerId },
      data: {
        marksAwarded,
        isCorrect: marksAwarded > 0,
        // Store rubric items and feedback in answer metadata via a DB note
        // In production this would be a separate grading_notes table
      },
    })

    // Recalculate total score for this result
    const allAnswers = await prisma.answer.findMany({
      where: { sessionId: answer.sessionId },
      select: { marksAwarded: true, question: { select: { type: true } } },
    })

    const ungradedTheory = allAnswers.filter(
      (a) => (a.question.type === 'theory' || a.question.type === 'audio') && a.marksAwarded === null
    )

    const newScore = allAnswers.reduce((sum, a) => sum + (a.marksAwarded ?? 0), 0)

    const result = await prisma.result.findFirst({ where: { sessionId: answer.sessionId } })
    if (result) {
      const exam = await prisma.exam.findUnique({
        where: { id: answer.session.examId },
        select: { totalMarks: true },
      })
      if (exam) {
        await prisma.result.update({
          where: { id: result.id },
          data: {
            score: newScore,
            percentage: (newScore / exam.totalMarks) * 100,
            gradingStatus: ungradedTheory.length === 0 ? 'complete' : 'partial',
          },
        })
      }
    }

    // Audit log
    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'grade_answer',
        resource: 'Answer',
        resourceId: answerId,
        metadata: {
          marksAwarded,
          questionMarks: answer.question.marks,
          feedback: feedback ?? null,
          rubricItems: rubricItems ?? null,
          flaggedForDoubleMarking: isDoubleMarkFlag ?? false,
        },
      },
    })

    return NextResponse.json({
      success: true,
      newScore,
      ungradedCount: ungradedTheory.length,
      gradingStatus: ungradedTheory.length === 0 ? 'complete' : 'partial',
    })
  } catch (err) {
    console.error('[POST /api/admin/results/[id]/grade]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
