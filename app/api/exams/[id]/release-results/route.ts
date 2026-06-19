import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { ReleaseResultsSchema } from '@/lib/validations'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json().catch(() => ({}))
    const parsed = ReleaseResultsSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { id } = await params

    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { id: true, status: true },
    })
    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })

    const releaseAt = parsed.data.releaseAt ? new Date(parsed.data.releaseAt) : new Date()

    const updated = await prisma.result.updateMany({
      where: { examId: id, isVoided: false },
      data: { resultReleasedAt: releaseAt },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: user.orgId,
        userId: user.sub,
        action: 'release_results',
        resource: 'Exam',
        resourceId: id,
        metadata: { releaseAt: releaseAt.toISOString(), count: updated.count },
      },
    })

    return NextResponse.json({ released: updated.count, releaseAt })
  } catch (err) {
    console.error('[POST /api/exams/[id]/release-results]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
