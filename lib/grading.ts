import { prisma } from './prisma'

export interface GradingResult {
  score: number
  percentage: number
  grade: string
  gradingStatus: 'pending' | 'partial' | 'complete'
}

// ─── MCQ Auto-Grading ─────────────────────────────────────────────────────────

export async function gradeExamSession(sessionId: string): Promise<GradingResult> {
  const session = await prisma.examSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: {
      exam: {
        include: {
          gradingScheme: true,
          questions: { select: { id: true, type: true, marks: true, correctAnswer: true } },
        },
      },
      answers: {
        include: {
          question: {
            select: { id: true, type: true, marks: true, correctAnswer: true },
          },
        },
      },
    },
  })

  let totalScore = 0
  let hasUngraded = false

  for (const answer of session.answers) {
    const q = answer.question

    if (q.type === 'theory' || q.type === 'audio') {
      hasUngraded = true
      continue
    }

    if (!q.correctAnswer || answer.answer === null) {
      // No correct answer defined — skip silently
      continue
    }

    let isCorrect = false
    let marksAwarded = 0

    if (q.type === 'mcq' || q.type === 'true_false' || q.type === 'image_based') {
      isCorrect = answer.answer === q.correctAnswer
      marksAwarded = isCorrect ? q.marks : 0

    } else if (q.type === 'fill_blank') {
      try {
        const regex = new RegExp(`^${q.correctAnswer}$`, 'i')
        isCorrect = regex.test(answer.answer ?? '')
      } catch {
        isCorrect = (answer.answer ?? '').toLowerCase().trim() === q.correctAnswer.toLowerCase().trim()
      }
      marksAwarded = isCorrect ? q.marks : 0

    } else if (q.type === 'multi_select') {
      const correct = JSON.parse(q.correctAnswer) as string[]
      const selected = JSON.parse(answer.answer ?? '[]') as string[]
      const correctSelected = selected.filter((s) => correct.includes(s)).length
      const wrongSelected = selected.filter((s) => !correct.includes(s)).length
      marksAwarded = Math.max(
        0,
        Math.round(((correctSelected - wrongSelected) / correct.length) * q.marks)
      )
      isCorrect = correctSelected === correct.length && wrongSelected === 0
    }

    await prisma.answer.update({
      where: { id: answer.id },
      data: { isCorrect, marksAwarded },
    })

    totalScore += marksAwarded
  }

  const totalMarks = session.exam.totalMarks
  const percentage = totalMarks > 0
    ? Math.round((totalScore / totalMarks) * 10000) / 100  // 2dp
    : 0

  // Apply grading scheme to derive letter grade
  let grade = 'F'
  if (session.exam.gradingScheme) {
    const bands = session.exam.gradingScheme.bands as Array<{ label: string; min: number; max: number }>
    const match = bands.find((b) => percentage >= b.min && percentage <= b.max)
    if (match) grade = match.label
  } else {
    // Default WAEC-style
    if (percentage >= 90)      grade = 'A1'
    else if (percentage >= 80) grade = 'A'
    else if (percentage >= 70) grade = 'B'
    else if (percentage >= 60) grade = 'C'
    else if (percentage >= 50) grade = 'D'
    else                       grade = 'F'
  }

  // FIX: use string literals not Prisma enum references
  const gradingStatus: 'pending' | 'partial' | 'complete' = hasUngraded ? 'partial' : 'complete'

  // Check result_release_mode to determine if we release immediately
  const settings = session.exam.settings as Record<string, unknown>
  const releaseMode = (settings.resultReleaseMode as string) ?? 'immediate'
  const resultReleasedAt = releaseMode === 'immediate' ? new Date() : null

  // Upsert result
  const existing = await prisma.result.findFirst({ where: { sessionId } })

  if (existing) {
    await prisma.result.update({
      where: { id: existing.id },
      data: { score: totalScore, percentage, grade, gradingStatus },
    })
  } else {
    const violations = session.violations as Array<{ severity: string }>
    await prisma.result.create({
      data: {
        userId:           session.userId,
        examId:           session.examId,
        sessionId,
        attemptNumber:    session.attemptNumber,
        score:            totalScore,
        percentage,
        grade,
        gradingStatus,
        isFlagged:        violations.some((v) => v.severity === 'critical'),
        resultReleasedAt,
      },
    })
  }

  return { score: totalScore, percentage, grade, gradingStatus }
}

// ─── Compute Rankings ─────────────────────────────────────────────────────────

export async function computeRankings(examId: string): Promise<void> {
  const results = await prisma.result.findMany({
    where: { examId, isVoided: false },
    orderBy: { percentage: 'desc' },
    select: { id: true },
  })

  if (results.length === 0) return

  await prisma.$transaction(
    results.map((r, index) =>
      prisma.result.update({
        where: { id: r.id },
        data: { rank: index + 1 },
      })
    )
  )
}

// ─── Grade derivation helper ─────────────────────────────────────────────────

export const DEFAULT_GRADING_BANDS = [
  { label: 'A1', min: 90, max: 100 },
  { label: 'A',  min: 80, max: 89  },
  { label: 'B',  min: 70, max: 79  },
  { label: 'C',  min: 60, max: 69  },
  { label: 'D',  min: 50, max: 59  },
  { label: 'F',  min: 0,  max: 49  },
]

export function deriveGrade(
  percentage: number,
  bands: Array<{ label: string; min: number; max: number }>
): string {
  return bands.find((b) => percentage >= b.min && percentage <= b.max)?.label ?? 'F'
}
