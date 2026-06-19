import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'super_admin'])

    const { id } = await params
    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      include: { _count: { select: { questions: true } } },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    if (exam._count.questions === 0) {
      return NextResponse.json({ error: 'Cannot publish an exam with no questions' }, { status: 400 })
    }

    const updated = await prisma.exam.update({
      where: { id },
      data: { status: 'active', isPublished: true },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'publish_exam',
        resource: 'Exam',
        resourceId: id,
      },
    })

    return NextResponse.json({ exam: updated })
  } catch (err) {
    console.error('[POST /api/exams/[id]/publish]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
