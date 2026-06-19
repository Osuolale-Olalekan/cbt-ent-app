import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { RegisterSchema } from '@/lib/validations'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const parsed = RegisterSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', issues: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { fullName, email, password, studentId, phone, organizationId } = parsed.data

    // Verify org exists and allows self-registration
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, isActive: true, settings: true, maxStudents: true },
    })

    if (!org || !org.isActive) {
      return NextResponse.json({ error: 'Organization not found or inactive' }, { status: 404 })
    }

    const settings = org.settings as Record<string, unknown>
    if (settings.allowSelfRegistration === false) {
      return NextResponse.json(
        { error: 'Self-registration is not enabled for this organization. Contact your administrator.' },
        { status: 403 }
      )
    }

    // Check seat limit
    const currentStudents = await prisma.user.count({
      where: { organizationId, role: 'student' },
    })
    if (currentStudents >= org.maxStudents) {
      return NextResponse.json(
        { error: 'Organization has reached its student seat limit. Contact your administrator.' },
        { status: 403 }
      )
    }

    // Check email uniqueness
    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } })
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })
    }

    const passwordHash = await hashPassword(password)

    const user = await prisma.user.create({
      data: {
        fullName,
        email: email.toLowerCase(),
        passwordHash,
        role: 'student',
        organizationId,
        studentId: studentId || null,
        phone: phone || null,
      },
      select: { id: true, fullName: true, email: true, role: true },
    })

    // TODO: send welcome email via notification queue
    // await enqueueNotification({ type: 'new_user_welcome', userId: user.id, organizationId })

    return NextResponse.json({ user }, { status: 201 })
  } catch (err) {
    console.error('[POST /api/auth/register]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
