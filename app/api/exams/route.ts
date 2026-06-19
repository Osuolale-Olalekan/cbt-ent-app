import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { CreateExamSchema } from '@/lib/validations'

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin', 'invigilator'])
    const { searchParams } = new URL(req.url)
    const page = parseInt(searchParams.get('page') ?? '1', 10)
    const limit = parseInt(searchParams.get('limit') ?? '20', 10)
    const status = searchParams.get('status')
    const cursor = searchParams.get('cursor')

    const where: Record<string, unknown> = { organizationId: user.orgId }
    if (status) where.status = status

    const [exams, total] = await prisma.$transaction([
      prisma.exam.findMany({
        where,
        include: {
          creator: { select: { id: true, fullName: true } },
          gradingScheme: { select: { id: true, name: true } },
          _count: { select: { questions: true, sessions: true, enrollments: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : { skip: (page - 1) * limit }),
      }),
      prisma.exam.count({ where }),
    ])

    return NextResponse.json({
      exams,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    })
  } catch (err) {
    console.error('[GET /api/exams]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = CreateExamSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', issues: parsed.error.flatten() },
        { status: 400 }
      )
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

    return NextResponse.json({ exam }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/exams]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
