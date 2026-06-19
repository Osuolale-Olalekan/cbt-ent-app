import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { UpdateExamSchema, RescheduleExamSchema } from '@/lib/validations'

// ─── GET /api/exams/[id] ──────────────────────────────────────────────────────
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const user = await requireRole(['admin', 'examiner', 'super_admin', 'invigilator', 'student'])
    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      include: {
        questions: user.role !== 'student'
          ? true
          : {
              select: {
                id: true, type: true, question: true,
                options: true, marks: true, difficulty: true, mediaUrl: true, orderIndex: true,
                // correctAnswer excluded for students
              },
            },
        _count: { select: { enrollments: true, sessions: true } },
        creator: { select: { fullName: true } },
        gradingScheme: true,
      },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    return NextResponse.json({ exam })
  } catch (err) {
    console.error('[GET /api/exams/[id]]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// ─── PUT /api/exams/[id] ──────────────────────────────────────────────────────
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = UpdateExamSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const exam = await prisma.exam.update({
      where: { id, organizationId: user.orgId },
      data: {
        ...parsed.data,
        startTime: parsed.data.startTime ? new Date(parsed.data.startTime) : undefined,
        endTime: parsed.data.endTime ? new Date(parsed.data.endTime) : undefined,
        updatedAt: new Date(),
      },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'update_exam',
        resource: 'Exam',
        resourceId: id,
        metadata: parsed.data,
      },
    })

    return NextResponse.json({ exam })
  } catch (err) {
    console.error('[PUT /api/exams/[id]]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// ─── DELETE /api/exams/[id] ───────────────────────────────────────────────────
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const user = await requireRole(['admin', 'super_admin'])

    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { status: true },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })

    if (exam.status === 'active') {
      return NextResponse.json({ error: 'Cannot delete an active exam' }, { status: 400 })
    }

    await prisma.exam.update({
      where: { id },
      data: { status: 'archived' },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'archive_exam',
        resource: 'Exam',
        resourceId: id,
      },
    })

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[DELETE /api/exams/[id]]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
