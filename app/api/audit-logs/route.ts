import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const { searchParams } = new URL(req.url)
    const page   = parseInt(searchParams.get('page')  ?? '1',  10)
    const limit  = parseInt(searchParams.get('limit') ?? '50', 10)
    const action = searchParams.get('action')
    const resource = searchParams.get('resource')

    const where: Record<string, unknown> = {
      organizationId: user.role === 'super_admin' && searchParams.get('orgId')
        ? searchParams.get('orgId')
        : user.orgId,
    }
    if (action)   where.action   = action
    if (resource) where.resource = resource

    const [logs, total] = await prisma.$transaction([
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { fullName: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: (page - 1) * limit,
      }),
      prisma.auditLog.count({ where }),
    ])

    return NextResponse.json({ logs, total, page, limit })
  } catch (err) {
    console.error('[GET /api/audit-logs]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
