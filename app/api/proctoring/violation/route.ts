import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { emitWarning } from '@/lib/socket'
import { ViolationSchema } from '@/lib/validations'
import { toSubmitTrigger } from '@/lib/prisma-enums'

const TAB_SWITCH_AUTO_SUBMIT = 3 // matches docs spec

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['student'])
    const body = await req.json()
    const parsed = ViolationSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { sessionId, type, severity, evidenceUrl, metadata } = parsed.data

    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      select: {
        userId:         true,
        examId:         true,
        isSubmitted:    true,
        tabSwitchCount: true,
        violations:     true,
        ipAddress:      true,
      },
    })

    if (!session || session.userId !== user.sub) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    if (session.isSubmitted) {
      return NextResponse.json({ logged: true, autoSubmit: false }) // already done
    }

    // Check IP change (session was started on different IP)
    const currentIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? req.headers.get('x-real-ip')
      ?? '127.0.0.1'

    const effectiveType    = type
    const effectiveSeverity = type === 'ip_change' || type === 'disconnect' || type === 'multiple_faces'
      ? 'critical'
      : severity

    const violation = {
      type:        effectiveType,
      severity:    effectiveSeverity,
      timestamp:   new Date().toISOString(),
      evidenceUrl: evidenceUrl ?? null,
      metadata:    metadata ?? null,
    }

    const updateData: Record<string, unknown> = {
      violations: { push: violation },
    }

    let autoSubmit = false
    let newTabCount = session.tabSwitchCount

    if (effectiveType === 'tab_switch') {
      newTabCount = session.tabSwitchCount + 1
      updateData.tabSwitchCount = newTabCount

      if (newTabCount >= TAB_SWITCH_AUTO_SUBMIT) {
        autoSubmit = true
        updateData.isSubmitted   = true
        updateData.endTime       = new Date()
        updateData.submitTrigger = 'tab_limit'
      } else {
        // Emit warning to admin dashboard
        emitWarning(
          session.examId,
          sessionId,
          `Tab switch #${newTabCount} — ${TAB_SWITCH_AUTO_SUBMIT - newTabCount} remaining before auto-submit`,
          newTabCount,
          newTabCount >= 2 ? 'critical' : 'warning'
        )
      }
    }

    if (effectiveType === 'ip_change' || effectiveType === 'disconnect') {
      autoSubmit               = true
      updateData.isSubmitted   = true
      updateData.endTime       = new Date()
      updateData.submitTrigger = effectiveType === 'ip_change' ? 'force_admin' : 'disconnect'
    }

    await prisma.examSession.update({
      where: { id: sessionId },
      data: updateData as Parameters<typeof prisma.examSession.update>[0]['data'],
    })

    // If auto-submit, run grading via queue
    if (autoSubmit) {
      const { enqueueGradeExam } = await import('@/lib/queue')
      await enqueueGradeExam(sessionId, toSubmitTrigger(String(updateData.submitTrigger))).catch(() => {})
    }

    return NextResponse.json({
      logged:         true,
      autoSubmit,
      tabSwitchCount: newTabCount,
      severity:       effectiveSeverity,
    })
  } catch (err) {
    console.error('[POST /api/proctoring/violation]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
