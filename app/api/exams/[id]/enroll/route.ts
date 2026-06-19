import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

const EnrollSchema = z.object({
  userIds: z.array(z.string().cuid()).min(1, 'At least one user required'),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = EnrollSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { id } = await params
    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { status: true },
    })
    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })

    const enrollments = await prisma.$transaction(
      parsed.data.userIds.map((userId) =>
        prisma.examEnrollment.upsert({
          where: { examId_userId: { examId: id, userId } },
          create: { examId: id, userId },
          update: {},
        })
      )
    )

    return NextResponse.json({ enrolled: enrollments.length })
  } catch (err) {
    console.error('[POST /api/exams/[id]/enroll]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
