import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

const SchemeSchema = z.object({
  name:  z.string().min(2).max(100),
  bands: z.array(z.object({
    label: z.string().min(1),
    min:   z.number().int().min(0),
    max:   z.number().int().max(100),
  })).min(1),
})

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const schemes = await prisma.gradingScheme.findMany({
      where: { organizationId: user.orgId },
      include: { _count: { select: { exams: true } } },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json({ schemes })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const body = await req.json()
    const parsed = SchemeSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }
    const scheme = await prisma.gradingScheme.create({
      data: { ...parsed.data, organizationId: user.orgId },
    })
    return NextResponse.json({ scheme }, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
