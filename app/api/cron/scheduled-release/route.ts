import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

function isAuthorized(req: NextRequest): boolean {
  return (
    req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
  )
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()

  // Exams in scheduled release mode with unreleased results whose release time has passed
  const pendingExams = await prisma.exam.findMany({
    where: {
      settings: { path: ['resultReleaseMode'], equals: 'scheduled' },
      results: {
        some: { resultReleasedAt: null, isVoided: false },
      },
    },
    select: {
      id: true,
      organizationId: true,
      settings: true,
      results: {
        where: { resultReleasedAt: null, isVoided: false },
        select: { userId: true },
      },
    },
  })

  let totalReleased = 0

  for (const exam of pendingExams) {
    const settings = exam.settings as Record<string, unknown>
    const releaseAt = settings.resultReleaseAt as string | null
    if (!releaseAt) continue

    // Skip if release time hasn't arrived yet
    if (new Date(releaseAt) > now) continue

    const { count } = await prisma.result.updateMany({
      where: { examId: exam.id, resultReleasedAt: null, isVoided: false },
      data: { resultReleasedAt: now },
    })

    if (count === 0) continue

    totalReleased += count
    console.log(`[cron/scheduled-release] Released ${count} results for exam ${exam.id}`)

    // Notify all affected students inline
    const userIds = exam.results.map((r) => r.userId)
    if (userIds.length > 0) {
      await notifyStudents(userIds, exam.id, exam.organizationId)
    }
  }

  console.log(`[cron/scheduled-release] Total released: ${totalReleased}`)
  return NextResponse.json({ checked: pendingExams.length, released: totalReleased })
}

// ─── Inline notification (no queue needed) ────────────────────────────────────
async function notifyStudents(
  userIds: string[],
  examId: string,
  organizationId: string
): Promise<void> {
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, fullName: true, email: true, phone: true },
  })

  for (const user of users) {
    // In-app notification
    await prisma.notification.create({
      data: {
        userId:         user.id,
        organizationId,
        title:          'Results Available',
        message:        'Your exam results have been released.',
        type:           'result_released',
        metadata:       { examId },
      },
    }).catch(() => {}) // non-fatal

    // Email via Resend
    const apiKey = process.env.RESEND_API_KEY
    if (apiKey && user.email) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization:  `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from:    'ExamCore <noreply@examcore.ng>',
          to:      user.email,
          subject: 'Your exam results are now available',
          html:    `<p>Hi ${user.fullName},</p><p>Your exam results are now available. <a href="${process.env.NEXT_PUBLIC_APP_URL}/student/results">View Results →</a></p>`,
        }),
      }).catch(() => {}) // non-fatal
    }

    // SMS via Termii
    const termiiKey = process.env.TERMII_API_KEY
    if (termiiKey && user.phone) {
      await fetch(`${process.env.TERMII_BASE_URL ?? 'https://api.ng.termii.com'}/api/sms/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to:      user.phone,
          from:    process.env.TERMII_SENDER_ID ?? 'ExamCore',
          sms:     `ExamCore: Your exam results are ready. Login to view your grade. ${process.env.NEXT_PUBLIC_APP_URL}/student/results`,
          type:    'plain',
          api_key: termiiKey,
          channel: 'generic',
        }),
      }).catch(() => {}) // non-fatal
    }
  }
}