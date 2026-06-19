/**
 * /api/cron/notify
 * Called directly (not on a schedule) from other cron routes or submit flows
 * to send multi-channel notifications without a worker process.
 *
 * POST /api/cron/notify  { type, userId?, userIds?, examId?, organizationId, metadata? }
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { NotificationJob } from '@/lib/queue'

function isAuthorized(req: NextRequest): boolean {
  return (
    req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
  )
}

// ─── Channel senders ──────────────────────────────────────────────────────────

async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'ExamCore <noreply@examcore.ng>', to, subject, html }),
  }).catch((err) => console.error('[notify] Email failed:', err))
}

async function sendSMS(to: string, message: string): Promise<void> {
  const apiKey = process.env.TERMII_API_KEY
  if (!apiKey) return
  await fetch(`${process.env.TERMII_BASE_URL ?? 'https://api.ng.termii.com'}/api/sms/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to, from: process.env.TERMII_SENDER_ID ?? 'ExamCore',
      sms: message, type: 'plain', api_key: apiKey, channel: 'generic',
    }),
  }).catch((err) => console.error('[notify] SMS failed:', err))
}

async function sendWhatsApp(phone: string, message: string): Promise<void> {
  const token   = process.env.WHATSAPP_TOKEN
  const phoneId = process.env.WHATSAPP_PHONE_ID
  if (!token || !phoneId) return
  await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: phone.replace(/\D/g, ''),
      type: 'text',
      text: { body: message },
    }),
  }).catch((err) => console.error('[notify] WhatsApp failed:', err))
}

// ─── Message builders ─────────────────────────────────────────────────────────

function buildMessages(payload: NotificationJob, fullName: string) {
  const { type, metadata } = payload
  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  switch (type) {
    case 'result_released':
      return {
        email:   { subject: 'Your exam results are now available', html: `<p>Hi ${fullName},</p><p>Your results are now available. <a href="${appUrl}/student/results">View Results →</a></p>` },
        sms:     `ExamCore: Your exam results are ready. Login to view your grade. ${appUrl}/student/results`,
        whatsapp:`Hi ${fullName}, your ExamCore results are ready! Login to view your score and grade.`,
        inApp:   { title: 'Results Available', message: 'Your exam results have been released.' },
      }
    case 'exam_scheduled':
      return {
        email:   { subject: 'Exam Scheduled', html: `<p>Hi ${fullName},</p><p>An exam has been scheduled for you. Login to view details.</p>` },
        sms:     `ExamCore: An exam has been scheduled for you. Login to view details.`,
        whatsapp:`Hi ${fullName}! You have a new exam scheduled on ExamCore. Please login to check the details.`,
        inApp:   { title: 'Exam Scheduled', message: 'A new exam has been assigned to you.' },
      }
    case 'exam_rescheduled': {
      const reason  = (metadata?.reason as string) ?? 'No reason provided'
      const newDate = metadata?.newStart ? new Date(metadata.newStart as string).toLocaleString('en-NG') : 'TBD'
      return {
        email:   { subject: 'Exam Rescheduled', html: `<p>Hi ${fullName},</p><p>Your exam has been rescheduled to <strong>${newDate}</strong>. Reason: ${reason}</p>` },
        sms:     `ExamCore: Your exam has been rescheduled to ${newDate}. Reason: ${reason}`,
        whatsapp:`Hi ${fullName}, your exam has been rescheduled to ${newDate}. Reason: ${reason}`,
        inApp:   { title: 'Exam Rescheduled', message: `Your exam has been moved to ${newDate}. Reason: ${reason}` },
      }
    }
    case 'exam_cancelled':
      return {
        email:   { subject: '⚠ Exam Cancelled', html: `<p>Hi ${fullName},</p><p>An exam has been cancelled. Reason: ${metadata?.reason ?? 'Not specified'}. Contact your institution for more info.</p>` },
        sms:     `ExamCore: Your exam has been cancelled. Reason: ${metadata?.reason ?? 'Contact your institution'}`,
        whatsapp:`⚠️ Hi ${fullName}, your exam has been cancelled. Reason: ${metadata?.reason ?? 'Please contact your institution'}`,
        inApp:   { title: '⚠ Exam Cancelled', message: `Reason: ${metadata?.reason ?? 'Contact your institution'}` },
      }
    case 'subscription_expiring':
      return {
        email:   { subject: 'Your ExamCore subscription is expiring soon', html: `<p>Hi ${fullName},</p><p>Your subscription expires in 7 days. Please renew to avoid service interruption.</p>` },
        sms:     'ExamCore: Your subscription expires in 7 days. Renew now to avoid disruption.',
        whatsapp:`Hi ${fullName}, your ExamCore subscription expires soon. Please renew to keep your CBT platform running.`,
        inApp:   { title: 'Subscription Expiring', message: 'Your subscription expires in 7 days. Please renew.' },
      }
    default:
      return null
  }
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const payload = (await req.json()) as NotificationJob
  const { userId, userIds, organizationId } = payload

  const recipientIds = userId ? [userId] : (userIds ?? [])
  if (recipientIds.length === 0) {
    return NextResponse.json({ error: 'No recipients provided' }, { status: 400 })
  }

  const users = await prisma.user.findMany({
    where: { id: { in: recipientIds } },
    select: { id: true, fullName: true, email: true, phone: true },
  })

  for (const user of users) {
    const msgs = buildMessages(payload, user.fullName)
    if (!msgs) continue

    await sendEmail(user.email, msgs.email.subject, msgs.email.html)

    if (user.phone) {
      await sendSMS(user.phone, msgs.sms)
      await sendWhatsApp(user.phone, msgs.whatsapp)
    }

    await prisma.notification.create({
      data: {
        userId:         user.id,
        organizationId,
        title:          msgs.inApp.title,
        message:        msgs.inApp.message,
        type:           payload.type,
        metadata:       payload.metadata,
      },
    }).catch(() => {})
  }

  console.log(`[notify] Sent ${payload.type} to ${users.length} recipient(s)`)
  return NextResponse.json({ sent: users.length })
}