import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { CreateQuestionSchema } from '@/lib/validations'
import { apiError } from '@/lib/apiError'

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const { searchParams } = new URL(req.url)
    const examId = searchParams.get('examId')
    const bankId = searchParams.get('bankId')
    const type = searchParams.get('type')
    const difficulty = searchParams.get('difficulty')
    const search = searchParams.get('search')
    const page = parseInt(searchParams.get('page') ?? '1', 10)
    const limit = parseInt(searchParams.get('limit') ?? '50', 10)

    const where: Record<string, unknown> = {}
    if (examId) where.examId = examId
    if (bankId) where.bankId = bankId
    if (type) where.type = type
    if (difficulty) where.difficulty = difficulty
    if (search) where.question = { contains: search, mode: 'insensitive' }

    const [questions, total] = await prisma.$transaction([
      prisma.question.findMany({
        where,
        orderBy: { orderIndex: 'asc' },
        take: limit,
        skip: (page - 1) * limit,
      }),
      prisma.question.count({ where }),
    ])

    return NextResponse.json({ questions, total, page, limit })
  } catch (err) {
    return apiError(err, '[GET /api/questions]')
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = CreateQuestionSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    // Verify bank or exam belongs to org
    if (parsed.data.examId) {
      const exam = await prisma.exam.findUnique({
        where: { id: parsed.data.examId, organizationId: user.orgId },
        select: { id: true },
      })
      if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })
    }

    const question = await prisma.question.create({ data: parsed.data })

    return NextResponse.json({ question }, { status: 201 })
  } catch (err) {
    return apiError(err, '[POST /api/questions]')
  }
}
