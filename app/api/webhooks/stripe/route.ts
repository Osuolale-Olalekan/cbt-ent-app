import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { toPlan } from '@/lib/prisma-enums'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? '', {
  apiVersion: '2024-06-20',
})

const STRIPE_PLAN_MAP: Record<string, { plan: string; maxStudents: number }> = {
  price_starter:      { plan: 'starter',      maxStudents: 500   },
  price_professional: { plan: 'professional', maxStudents: 5000  },
  price_enterprise:   { plan: 'enterprise',   maxStudents: 99999 },
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text()
  const signature = req.headers.get('stripe-signature') ?? ''
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? ''

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
  } catch (err) {
    console.error('[Stripe Webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  const { type, data } = event

  try {
    switch (type) {
      // ── Subscription created/renewed ───────────────────────────────────────
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const sub = data.object as Stripe.Subscription
        const orgId = sub.metadata?.organizationId

        if (!orgId) break

        const priceId = sub.items.data[0]?.price.id ?? ''
        const planConfig = STRIPE_PLAN_MAP[priceId] ?? { plan: 'starter', maxStudents: 500 }

        const periodStart = new Date(sub.current_period_start * 1000)
        const periodEnd   = new Date(sub.current_period_end   * 1000)

        await prisma.organization.update({
          where: { id: orgId },
          data: {
            plan: toPlan(planConfig.plan),
            maxStudents: planConfig.maxStudents,
            planExpiresAt: periodEnd,
          },
        })

        await prisma.subscription.upsert({
          where: { id: sub.id },
          create: {
            id: sub.id,
            organizationId: orgId,
            provider: 'stripe',
            providerSubId: sub.id,
            plan: toPlan(planConfig.plan),
            status: sub.status,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
          },
          update: {
            status: sub.status,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
          },
        })

        console.log(`[Stripe] Subscription ${type} for org ${orgId} — plan: ${planConfig.plan}`)
        break
      }

      // ── Subscription cancelled ─────────────────────────────────────────────
      case 'customer.subscription.deleted': {
        const sub = data.object as Stripe.Subscription
        const orgId = sub.metadata?.organizationId

        if (orgId) {
          await prisma.organization.update({
            where: { id: orgId },
            data: { plan: 'free', maxStudents: 50 },
          })
          await prisma.subscription.updateMany({
            where: { organizationId: orgId, providerSubId: sub.id },
            data: { status: 'cancelled' },
          })
        }
        break
      }

      // ── Payment succeeded ──────────────────────────────────────────────────
      case 'invoice.payment_succeeded': {
        const invoice = data.object as Stripe.Invoice
        const orgId = (invoice.subscription_details?.metadata?.organizationId) ??
                      (invoice.metadata?.organizationId)

        if (orgId) {
          // Extend plan expiry
          const newExpiry = new Date()
          newExpiry.setMonth(newExpiry.getMonth() + 1)
          await prisma.organization.update({
            where: { id: orgId },
            data: { planExpiresAt: newExpiry },
          })
        }
        break
      }

      // ── Payment failed ─────────────────────────────────────────────────────
      case 'invoice.payment_failed': {
        const invoice = data.object as Stripe.Invoice
        const orgId = invoice.metadata?.organizationId

        if (orgId) {
          // Lock org after multiple failed attempts
          const attemptCount = invoice.attempt_count ?? 1
          if (attemptCount >= 3) {
            await prisma.organization.update({
              where: { id: orgId },
              data: { plan: 'free', maxStudents: 50 },
            })
            console.warn(`[Stripe] Org ${orgId} locked after ${attemptCount} failed payment attempts`)
          }
        }
        break
      }

      default:
        console.log(`[Stripe Webhook] Unhandled event: ${type}`)
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('[Stripe Webhook] Handler error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
