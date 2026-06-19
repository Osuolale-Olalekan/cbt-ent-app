import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { toPlan } from '@/lib/prisma-enums'

function verifyPaystackSignature(body: string, signature: string): boolean {
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET!
  const hash = crypto.createHmac('sha512', secret).update(body).digest('hex')
  return hash === signature
}

const PLAN_LIMITS: Record<string, { maxStudents: number; plan: string }> = {
  PLN_free:         { maxStudents: 50,    plan: 'free' },
  PLN_starter:      { maxStudents: 500,   plan: 'starter' },
  PLN_professional: { maxStudents: 5000,  plan: 'professional' },
  PLN_enterprise:   { maxStudents: 99999, plan: 'enterprise' },
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const signature = req.headers.get('x-paystack-signature') ?? ''

    if (!verifyPaystackSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const event = JSON.parse(rawBody)
    const { event: eventType, data } = event

    switch (eventType) {
      case 'charge.success': {
        // Activate or extend subscription
        const orgId = data.metadata?.organizationId
        const planCode = data.plan?.plan_code

        if (orgId) {
          const planConfig = PLAN_LIMITS[planCode] ?? PLAN_LIMITS['PLN_starter']
          const periodEnd = new Date()
          periodEnd.setMonth(periodEnd.getMonth() + 1)

          await prisma.organization.update({
            where: { id: orgId },
            data: {
              plan: toPlan(planConfig.plan),
              maxStudents: planConfig.maxStudents,
              planExpiresAt: periodEnd,
            },
          })

          await prisma.subscription.upsert({
            where: { id: data.subscription_code ?? data.reference },
            create: {
              id: data.subscription_code ?? data.reference,
              organizationId: orgId,
              provider: 'paystack',
              providerSubId: data.subscription_code,
              plan: toPlan(planConfig.plan),
              status: 'active',
              currentPeriodStart: new Date(),
              currentPeriodEnd: periodEnd,
            },
            update: {
              status: 'active',
              currentPeriodStart: new Date(),
              currentPeriodEnd: periodEnd,
            },
          })
        }
        break
      }

      case 'subscription.disable': {
        const orgId = data.metadata?.organizationId
        if (orgId) {
          await prisma.organization.update({
            where: { id: orgId },
            data: { plan: 'free', maxStudents: 50 },
          })
        }
        break
      }

      case 'invoice.payment_failed': {
        // Track failed attempts — lock after 3
        const orgId = data.metadata?.organizationId
        if (orgId) {
          // TODO: increment failure counter and lock after 3
          console.warn(`[Paystack] Payment failed for org ${orgId}`)
        }
        break
      }

      default:
        console.log(`[Paystack webhook] Unhandled event: ${eventType}`)
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('[POST /api/webhooks/paystack]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
