import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { redis, TIMER_KEY } from '@/lib/redis'
import { emitTimeExtended, emitWarning } from '@/lib/socket'
import { ExtendTimeSchema } from '@/lib/validations'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const granter = await requireRole(['admin', 'invigilator', 'super_admin'])
    const body = await req.json()
    const parsed = ExtendTimeSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { extraMinutes, reason } = parsed.data
    const sessionId = id

    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        exam: { select: { organizationId: true, settings: true, id: true } },
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Org isolation
    if (session.exam.organizationId !== granter.orgId && granter.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (session.isSubmitted) {
      return NextResponse.json({ error: 'Session already submitted' }, { status: 400 })
    }

    // Check max extension limit
    const settings = session.exam.settings as Record<string, unknown>
    const maxExtension = (settings.maxExtensionMinutes as number) ?? 60
    const existingExtensions = session.timeExtensions as Array<{ extraMinutes: number }>
    const totalExtended = existingExtensions.reduce((sum, e) => sum + e.extraMinutes, 0)

    if (totalExtended + extraMinutes > maxExtension) {
      return NextResponse.json(
        { error: `Maximum extension of ${maxExtension} minutes exceeded` },
        { status: 400 }
      )
    }

    // Extend Redis timer
    const currentEnd = await redis.get(TIMER_KEY(sessionId))
    let newEndTimestamp: number | null = null
    if (currentEnd) {
      newEndTimestamp = parseInt(currentEnd, 10) + extraMinutes * 60 * 1000
      await redis.set(TIMER_KEY(sessionId), newEndTimestamp.toString(), 'KEEPTTL')
    }

    // Log extension in DB
    const extension = {
      extraMinutes,
      reason,
      grantedBy: granter.sub,
      grantedAt: new Date().toISOString(),
    }

    await prisma.examSession.update({
      where: { id: sessionId },
      data: { timeExtensions: { push: extension } },
    })

    // Emit Socket.io event so the student's timer updates immediately
    if (newEndTimestamp) {
      emitTimeExtended(session.examId, sessionId, extraMinutes, newEndTimestamp, granter.sub)
    }

    // Also emit a warning message to the student's UI
    emitWarning(
      session.examId,
      sessionId,
      `Your exam time has been extended by ${extraMinutes} minute${extraMinutes !== 1 ? 's' : ''} by your invigilator.`,
      0,
      'warning'
    )

    // Audit log
    await prisma.auditLog.create({
      data: {
        organizationId: granter.orgId,
        userId:         granter.sub,
        action:         'extend_exam_time',
        resource:       'ExamSession',
        resourceId:     sessionId,
        metadata:       extension,
      },
    })

    return NextResponse.json({
      success:      true,
      extraMinutes,
      totalExtended: totalExtended + extraMinutes,
      newEndTimestamp,
    })
  } catch (err) {
    console.error('[POST /api/exam-session/[id]/extend]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const granter = await requireRole(['admin', 'invigilator', 'super_admin'])
    const body = await req.json()
    const parsed = ExtendTimeSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { id } = await params
    const { extraMinutes, reason } = parsed.data
    const sessionId = id

    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        exam: { select: { organizationId: true, settings: true } },
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    // Org isolation
    if (session.exam.organizationId !== granter.orgId && granter.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (session.isSubmitted) {
      return NextResponse.json({ error: 'Session already submitted' }, { status: 400 })
    }

    // Check max extension limit
    const settings = session.exam.settings as Record<string, unknown>
    const maxExtension = (settings.maxExtensionMinutes as number) ?? 60
    const existingExtensions = session.timeExtensions as Array<{ extraMinutes: number }>
    const totalExtended = existingExtensions.reduce((sum, e) => sum + e.extraMinutes, 0)

    if (totalExtended + extraMinutes > maxExtension) {
      return NextResponse.json(
        { error: `Maximum extension of ${maxExtension} minutes exceeded` },
        { status: 400 }
      )
    }

    // Extend Redis timer
    const currentEnd = await redis.get(TIMER_KEY(sessionId))
    if (currentEnd) {
      const newEnd = parseInt(currentEnd, 10) + extraMinutes * 60 * 1000
      await redis.set(TIMER_KEY(sessionId), newEnd.toString(), 'KEEPTTL')
    }

    // Log extension in DB
    const extension = {
      extraMinutes,
      reason,
      grantedBy: granter.sub,
      grantedAt: new Date().toISOString(),
    }

    await prisma.examSession.update({
      where: { id: sessionId },
      data: {
        timeExtensions: {
          push: extension,
        },
      },
    })

    // Audit log
    await prisma.auditLog.create({
      data: {
        organizationId: granter.orgId,
        userId: granter.sub,
        action: 'extend_exam_time',
        resource: 'ExamSession',
        resourceId: sessionId,
        metadata: extension,
      },
    })

    return NextResponse.json({ success: true, extraMinutes, totalExtended: totalExtended + extraMinutes })
  } catch (err) {
    console.error('[POST /api/exam-session/[id]/extend]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
