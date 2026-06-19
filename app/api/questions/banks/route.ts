import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

const CreateBankSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().optional(),
})

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])

    const banks = await prisma.questionBank.findMany({
      where: { organizationId: user.orgId },
      include: {
        _count: { select: { questions: true } },
      },
      orderBy: { name: 'asc' },
    })

    return NextResponse.json({ banks })
  } catch (err) {
    console.error('[GET /api/questions/banks]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = CreateBankSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const bank = await prisma.questionBank.create({
      data: {
        ...parsed.data,
        organizationId: user.orgId,
      },
    })

    return NextResponse.json({ bank }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/questions/banks]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
