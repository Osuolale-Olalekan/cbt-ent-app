import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { UpdateUserSchema } from '@/lib/validations'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'super_admin'])
    const { id } = await params
    const found = await prisma.user.findUnique({
      where: { id, organizationId: user.orgId },
      select: {
        id: true, fullName: true, email: true, role: true,
        studentId: true, phone: true, avatarUrl: true,
        isActive: true, lastLoginAt: true, createdAt: true,
      },
    })
    if (!found) return NextResponse.json({ error: 'User not found' }, { status: 404 })
    return NextResponse.json({ user: found })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireRole(['admin', 'super_admin'])
    const body = await req.json()
    const parsed = UpdateUserSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { id } = await params
    const updated = await prisma.user.update({
      where: { id, organizationId: admin.orgId },
      data: parsed.data,
      select: { id: true, fullName: true, email: true, role: true, isActive: true },
    })

    await prisma.auditLog.create({
      data: {
        organizationId: admin.orgId,
        userId: admin.sub,
        action: 'update_user',
        resource: 'User',
        resourceId: id,
        metadata: parsed.data,
      },
    })

    return NextResponse.json({ user: updated })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Toggle isActive
  try {
    const admin = await requireRole(['admin', 'super_admin'])
    const { id } = await params
    const found = await prisma.user.findUnique({
      where: { id, organizationId: admin.orgId },
      select: { isActive: true },
    })
    if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !found.isActive },
      select: { id: true, isActive: true },
    })

    return NextResponse.json({ user: updated })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
