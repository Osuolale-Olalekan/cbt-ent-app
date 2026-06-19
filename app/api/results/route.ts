import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { ManualGradeSchema } from '@/lib/validations'

// GET /api/results?examId=xxx  — admin: all results for exam
// GET /api/results/mine        — student: own results
export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin', 'invigilator', 'student'])
    const { searchParams } = new URL(req.url)
    const examId = searchParams.get('examId')
    const mine = searchParams.get('mine') === 'true'
    const page = parseInt(searchParams.get('page') ?? '1', 10)
    const limit = parseInt(searchParams.get('limit') ?? '50', 10)

    if (user.role === 'student' || mine) {
      // Students can only see their own released results
      const results = await prisma.result.findMany({
        where: {
          userId: user.sub,
          isVoided: false,
          resultReleasedAt: { lte: new Date() },
          ...(examId ? { examId } : {}),
        },
        include: {
          exam: { select: { id: true, title: true, totalMarks: true, passMark: true, examType: true } },
          session: { select: { startTime: true, endTime: true, violations: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: (page - 1) * limit,
      })
      return NextResponse.json({ results })
    }

    // Admin/examiner: all results for an exam
    if (!examId) {
      return NextResponse.json({ error: 'examId is required for admin result queries' }, { status: 400 })
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId, organizationId: user.orgId },
      select: { id: true },
    })
    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })

    const [results, total] = await prisma.$transaction([
      prisma.result.findMany({
        where: { examId, isVoided: false },
        include: {
          user: { select: { id: true, fullName: true, email: true, studentId: true } },
          session: {
            select: {
              startTime: true, endTime: true,
              tabSwitchCount: true, violations: true, submitTrigger: true,
            },
          },
        },
        orderBy: { percentage: 'desc' },
        take: limit,
        skip: (page - 1) * limit,
      }),
      prisma.result.count({ where: { examId, isVoided: false } }),
    ])

    return NextResponse.json({ results, total, page, limit })
  } catch (err) {
    console.error('[GET /api/results]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/results/grade — manual grade a theory answer
export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = ManualGradeSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { answerId, marksAwarded } = parsed.data

    const answer = await prisma.answer.findUnique({
      where: { id: answerId },
      include: {
        question: { select: { marks: true, type: true } },
        session: { select: { examId: true } },
      },
    })

    if (!answer) return NextResponse.json({ error: 'Answer not found' }, { status: 404 })

    if (marksAwarded > answer.question.marks) {
      return NextResponse.json(
        { error: `Marks awarded (${marksAwarded}) cannot exceed question marks (${answer.question.marks})` },
        { status: 400 }
      )
    }

    await prisma.answer.update({
      where: { id: answerId },
      data: { marksAwarded, isCorrect: marksAwarded > 0 },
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
        where: { id: result.examId },
        select: { totalMarks: true },
      })
      const newPct = exam ? (newScore / exam.totalMarks) * 100 : result.percentage

      await prisma.result.update({
        where: { id: result.id },
        data: {
          score: newScore,
          percentage: newPct,
          gradingStatus: ungradedTheory.length === 0 ? 'complete' : 'partial',
        },
      })
    }

    return NextResponse.json({ success: true, newScore })
  } catch (err) {
    console.error('[POST /api/results/grade]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
