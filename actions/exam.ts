'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { CreateExamSchema, UpdateExamSchema, RescheduleExamSchema } from '@/lib/validations'
import { enqueueNotification } from '@/lib/queue'

// ─── Create exam ──────────────────────────────────────────────────────────────
export async function createExam(formData: FormData) {
  const user = await requireRole(['admin', 'examiner', 'super_admin'])

  const raw = Object.fromEntries(formData.entries())
  const parsed = CreateExamSchema.safeParse({
    ...raw,
    duration: parseInt(raw.duration as string, 10),
    passMark: parseInt(raw.passMark as string, 10),
    totalMarks: parseInt(raw.totalMarks as string, 10),
  })

  if (!parsed.success) {
    throw new Error(JSON.stringify(parsed.error.flatten()))
  }

  const exam = await prisma.exam.create({
    data: {
      ...parsed.data,
      organizationId: user.orgId,
      createdBy: user.sub,
      startTime: parsed.data.startTime ? new Date(parsed.data.startTime) : undefined,
      endTime: parsed.data.endTime ? new Date(parsed.data.endTime) : undefined,
    },
  })

  await prisma.auditLog.create({
    data: {
      organizationId: user.orgId,
      userId: user.sub,
      action: 'create_exam',
      resource: 'Exam',
      resourceId: exam.id,
      metadata: { title: exam.title },
    },
  })

  revalidatePath('/admin/exams')
  redirect(`/admin/exams/${exam.id}`)
}

// ─── Publish exam ─────────────────────────────────────────────────────────────
export async function publishExam(examId: string) {
  const user = await requireRole(['admin', 'super_admin'])

  const exam = await prisma.exam.findUnique({
    where: { id: examId, organizationId: user.orgId },
    include: {
      _count: { select: { questions: true } },
      enrollments: { select: { userId: true } },
    },
  })

  if (!exam) throw new Error('Exam not found')
  if (exam._count.questions === 0) throw new Error('Cannot publish: no questions added')

  await prisma.exam.update({
    where: { id: examId },
    data: { status: 'active', isPublished: true },
  })

  // Notify enrolled students
  if (exam.enrollments.length > 0) {
    await enqueueNotification({
      type: 'exam_scheduled',
      userIds: exam.enrollments.map((e) => e.userId),
      examId,
      organizationId: user.orgId,
    })
  }

  revalidatePath('/admin/exams')
  revalidatePath(`/admin/exams/${examId}`)
}

// ─── Manual grade a theory answer ────────────────────────────────────────────
export async function gradeAnswer(answerId: string, marksAwarded: number, feedback?: string) {
  const user = await requireRole(['admin', 'examiner', 'super_admin'])

  const answer = await prisma.answer.findUnique({
    where: { id: answerId },
    include: {
      question: { select: { marks: true } },
      session: { select: { examId: true, userId: true } },
    },
  })

  if (!answer) throw new Error('Answer not found')
  if (marksAwarded > answer.question.marks) {
    throw new Error(`Cannot award more than ${answer.question.marks} marks`)
  }

  await prisma.answer.update({
    where: { id: answerId },
    data: { marksAwarded, isCorrect: marksAwarded > 0 },
  })

  // Recalculate result total
  const allAnswers = await prisma.answer.findMany({
    where: { sessionId: answer.session.examId },
    select: { marksAwarded: true },
  })

  const newScore = allAnswers.reduce((sum, a) => sum + (a.marksAwarded ?? 0), 0)
  const exam = await prisma.exam.findUnique({
    where: { id: answer.session.examId },
    select: { totalMarks: true },
  })

  const result = await prisma.result.findFirst({ where: { sessionId: answer.sessionId } })
  if (result && exam) {
    const newPct = (newScore / exam.totalMarks) * 100
    const ungradedCount = allAnswers.filter((a) => a.marksAwarded === null).length

    await prisma.result.update({
      where: { id: result.id },
      data: {
        score: newScore,
        percentage: newPct,
        gradingStatus: ungradedCount === 0 ? 'complete' : 'partial',
      },
    })
  }

  revalidatePath('/admin/results')
}

// ─── Release results ──────────────────────────────────────────────────────────
export async function releaseResults(examId: string) {
  const user = await requireRole(['admin', 'super_admin'])

  const exam = await prisma.exam.findUnique({
    where: { id: examId, organizationId: user.orgId },
    include: {
      results: {
        where: { isVoided: false },
        select: { userId: true, id: true },
      },
    },
  })

  if (!exam) throw new Error('Exam not found')

  await prisma.result.updateMany({
    where: { examId, isVoided: false },
    data: { resultReleasedAt: new Date() },
  })

  // Notify all students
  await enqueueNotification({
    type: 'result_released',
    userIds: exam.results.map((r) => r.userId),
    examId,
    organizationId: user.orgId,
  })

  await prisma.auditLog.create({
    data: {
      organizationId: user.orgId,
      userId: user.sub,
      action: 'release_results',
      resource: 'Exam',
      resourceId: examId,
      metadata: { count: exam.results.length },
    },
  })

  revalidatePath('/admin/results')
}
