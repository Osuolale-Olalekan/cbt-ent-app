import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { hashPassword } from '@/lib/auth'
import { CreateUserSchema } from '@/lib/validations'
import { toRole } from '@/lib/prisma-enums'

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const { searchParams } = new URL(req.url)
    const role = searchParams.get('role')
    const search = searchParams.get('search')
    const page = parseInt(searchParams.get('page') ?? '1', 10)
    const limit = parseInt(searchParams.get('limit') ?? '50', 10)

    const where: Record<string, unknown> = { organizationId: user.orgId }
    if (role) where.role = role
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { studentId: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: {
          id: true, fullName: true, email: true, role: true,
          studentId: true, phone: true, isActive: true,
          avatarUrl: true, lastLoginAt: true, createdAt: true,
          emailVerifiedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: (page - 1) * limit,
      }),
      prisma.user.count({ where }),
    ])

    return NextResponse.json({ users, total, page, limit })
  } catch (err) {
    console.error('[GET /api/admin/users]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(['admin', 'super_admin'])
    const body = await req.json()
    const parsed = CreateUserSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } })
    if (existing) {
      return NextResponse.json({ error: 'Email already in use' }, { status: 409 })
    }

    const passwordHash = await hashPassword(parsed.data.password)

    const newUser = await prisma.user.create({
      data: {
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        passwordHash,
        role: toRole(parsed.data.role),
        organizationId: admin.orgId,
        studentId: parsed.data.studentId,
        phone: parsed.data.phone,
        avatarUrl: parsed.data.avatarUrl,
      },
      select: {
        id: true, fullName: true, email: true, role: true,
        studentId: true, isActive: true, createdAt: true,
      },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: admin.orgId,
        userId: admin.sub,
        action: 'create_user',
        resource: 'User',
        resourceId: newUser.id,
        metadata: { role: newUser.role, email: newUser.email },
      },
    })

    return NextResponse.json({ user: newUser }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/admin/users]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
