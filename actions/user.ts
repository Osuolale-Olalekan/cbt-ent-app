'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { hashPassword } from '@/lib/auth'
import { CreateUserSchema } from '@/lib/validations'
import { toRole } from '@/lib/prisma-enums'

export async function createUser(formData: FormData) {
  const admin = await requireRole(['admin', 'super_admin'])

  const raw = Object.fromEntries(formData.entries())
  const parsed = CreateUserSchema.safeParse(raw)
  if (!parsed.success) throw new Error(JSON.stringify(parsed.error.flatten()))

  const exists = await prisma.user.findUnique({ where: { email: parsed.data.email } })
  if (exists) throw new Error('Email already in use')

  const passwordHash = await hashPassword(parsed.data.password)

  await prisma.user.create({
    data: {
      fullName:       parsed.data.fullName,
      email:          parsed.data.email.toLowerCase(),
      passwordHash,
      role:           toRole(parsed.data.role),
      organizationId: admin.orgId,
      studentId:      parsed.data.studentId,
      phone:          parsed.data.phone,
    },
  })

  revalidatePath('/admin/users')
}

export async function toggleUserActive(userId: string) {
  const admin = await requireRole(['admin', 'super_admin'])

  const user = await prisma.user.findUnique({
    where: { id: userId, organizationId: admin.orgId },
    select: { isActive: true },
  })
  if (!user) throw new Error('User not found')

  await prisma.user.update({
    where: { id: userId },
    data: { isActive: !user.isActive },
  })

  revalidatePath('/admin/users')
}

export async function bulkEnrollStudents(examId: string, studentIds: string[]) {
  const admin = await requireRole(['admin', 'examiner', 'super_admin'])

  const exam = await prisma.exam.findUnique({
    where: { id: examId, organizationId: admin.orgId },
    select: { id: true },
  })
  if (!exam) throw new Error('Exam not found')

  await prisma.$transaction(
    studentIds.map((userId) =>
      prisma.examEnrollment.upsert({
        where: { examId_userId: { examId, userId } },
        create: { examId, userId },
        update: {},
      })
    )
  )

  revalidatePath(`/admin/exams/${examId}`)
}
