import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Badge, Table, Th, Td, Tr } from '@/components/ui'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const PLANS = [
  {
    name:       'Free',
    plan:       'free',
    price:      '₦0',
    period:     'forever',
    students:   50,
    exams:      5,
    proctoring: 'None',
    features:   ['Basic exam creation', 'MCQ auto-grading', 'CSV export'],
  },
  {
    name:       'Starter',
    plan:       'starter',
    price:      '₦25,000',
    period:     '/month',
    students:   500,
    exams:      20,
    proctoring: 'Basic (tab detection)',
    features:   ['Everything in Free', 'Basic anti-cheat', 'SMS notifications (Termii)', 'Manual grading'],
  },
  {
    name:       'Professional',
    plan:       'professional',
    price:      '₦80,000',
    period:     '/month',
    students:   5000,
    exams:      'Unlimited',
    proctoring: 'AI (face-api.js)',
    features:   ['Everything in Starter', 'AI proctoring', 'Analytics dashboard', 'Digital certificates', 'CAT/adaptive exams'],
    recommended: true,
  },
  {
    name:       'Enterprise',
    plan:       'enterprise',
    price:      'Custom',
    period:     '',
    students:   'Unlimited',
    exams:      'Unlimited',
    proctoring: 'Full + SLA',
    features:   ['Everything in Pro', 'Dedicated support', 'SLA guarantee', 'Custom integrations', 'On-premise option'],
  },
]

export default async function AdminBillingPage() {
  const user = await requireRole(['admin', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [org, subscriptions] = await prisma.$transaction([
    prisma.organization.findUnique({
      where: { id: user.orgId },
      select: { name: true, plan: true, planExpiresAt: true, maxStudents: true },
    }),
    prisma.subscription.findMany({
      where: { organizationId: user.orgId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
  ])

  if (!org) return null

  const currentPlan = PLANS.find((p) => p.plan === org.plan) ?? PLANS[0]
  const studentCount = await prisma.user.count({
    where: { organizationId: user.orgId, role: 'student' },
  })

  return (
    <AdminShell title="Billing & Subscriptions">
      {/* Current plan hero */}
      <div className="grid lg:grid-cols-3 gap-5 mb-6">
        <div className="lg:col-span-2 bg-gradient-to-br from-[#141929] to-[#0f1320] border-2 border-blue-500/30 rounded-2xl p-6">
          <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
            <div>
              <Badge variant="blue" className="mb-2">Current Plan</Badge>
              <h2 className="text-2xl font-bold text-[#e8eaf0]">{currentPlan.name}</h2>
              <p className="text-[#9aa3c0] text-sm mt-0.5">{org.name}</p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-bold text-blue-400">{currentPlan.price}</p>
              <p className="text-xs text-[#6b7494]">{currentPlan.period}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            {[
              { label: 'Students Used',  value: `${studentCount} / ${org.maxStudents}` },
              { label: 'Exams/Month',    value: currentPlan.exams.toString() },
              { label: 'Proctoring',     value: currentPlan.proctoring },
              { label: 'Renews',         value: org.planExpiresAt ? new Date(org.planExpiresAt).toLocaleDateString('en-NG') : 'Active' },
            ].map((item) => (
              <div key={item.label} className="bg-[#0a0d14]/60 rounded-xl p-3">
                <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-1">{item.label}</p>
                <p className="text-sm font-semibold text-[#e8eaf0]">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Student usage bar */}
          <div>
            <div className="flex justify-between text-xs text-[#6b7494] mb-1.5">
              <span>Student seats</span>
              <span>{Math.round((studentCount / org.maxStudents) * 100)}% used</span>
            </div>
            <div className="h-2 bg-[#1e2640] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, (studentCount / org.maxStudents) * 100)}%`,
                  background: (studentCount / org.maxStudents) > 0.9 ? '#ef4444' : '#4f7cff',
                }}
              />
            </div>
          </div>
        </div>

        {/* Quick actions */}
        <div className="space-y-3">
          <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-4">
            <p className="text-xs font-semibold text-[#9aa3c0] mb-3">Quick Actions</p>
            <div className="space-y-2">
              <button className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
                Upgrade Plan
              </button>
              <button className="w-full px-4 py-2.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
                Manage Subscription
              </button>
              <button className="w-full px-4 py-2.5 bg-transparent border border-[#2a3350] text-[#6b7494] text-sm rounded-lg hover:bg-[#141929] transition-colors">
                Download Invoice
              </button>
            </div>
          </div>
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4">
            <p className="text-xs font-semibold text-amber-400 mb-1">💡 Paystack Billing</p>
            <p className="text-xs text-[#9aa3c0]">
              Naira billing via Paystack. Lower fees for Nigerian transactions. USD billing via Stripe available.
            </p>
          </div>
        </div>
      </div>

      {/* Plan comparison */}
      <Card className="mb-5">
        <CardHeader title="Available Plans" />
        <div className="p-5 grid md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PLANS.map((plan) => (
            <div
              key={plan.plan}
              className={`rounded-xl p-4 border transition-all ${
                plan.plan === org.plan
                  ? 'border-blue-500/40 bg-blue-500/5'
                  : plan.recommended
                  ? 'border-violet-500/30 bg-violet-500/5'
                  : 'border-[#2a3350] bg-[#0f1320]'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-[#e8eaf0] text-sm">{plan.name}</h3>
                {plan.plan === org.plan && <Badge variant="blue">Current</Badge>}
                {plan.recommended && plan.plan !== org.plan && <Badge variant="purple">Popular</Badge>}
              </div>
              <p className="text-xl font-bold text-[#e8eaf0] mb-0.5">{plan.price}</p>
              <p className="text-xs text-[#6b7494] mb-4">{plan.period || 'custom pricing'}</p>
              <div className="space-y-1.5 mb-4">
                {[
                  `${plan.students} students`,
                  `${plan.exams} exams/mo`,
                  plan.proctoring,
                ].map((f) => (
                  <div key={f} className="flex items-center gap-2 text-xs text-[#9aa3c0]">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22d3a0" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    {f}
                  </div>
                ))}
              </div>
              <button
                disabled={plan.plan === org.plan}
                className={`w-full py-2 text-xs font-semibold rounded-lg transition-colors ${
                  plan.plan === org.plan
                    ? 'bg-[#1e2640] text-[#6b7494] cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                }`}
              >
                {plan.plan === org.plan ? 'Current Plan' : plan.plan === 'enterprise' ? 'Contact Sales' : 'Upgrade'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Billing history */}
      <Card>
        <CardHeader title="Billing History" />
        {subscriptions.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#6b7494]">No billing history yet</div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Plan</Th>
                <Th>Provider</Th>
                <Th>Period</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {subscriptions.map((sub) => (
                <Tr key={sub.id}>
                  <Td>
                    <span className="text-xs text-[#9aa3c0]">
                      {new Date(sub.createdAt).toLocaleDateString('en-NG')}
                    </span>
                  </Td>
                  <Td>
                    <span className="capitalize text-xs font-semibold text-[#e8eaf0]">{sub.plan}</span>
                  </Td>
                  <Td>
                    <Badge variant={sub.provider === 'paystack' ? 'green' : 'blue'}>
                      {sub.provider}
                    </Badge>
                  </Td>
                  <Td>
                    <span className="text-xs text-[#6b7494]">
                      {new Date(sub.currentPeriodStart).toLocaleDateString('en-NG')} –{' '}
                      {new Date(sub.currentPeriodEnd).toLocaleDateString('en-NG')}
                    </span>
                  </Td>
                  <Td>
                    <Badge variant={sub.status === 'active' ? 'green' : sub.status === 'cancelled' ? 'red' : 'amber'}>
                      {sub.status}
                    </Badge>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </AdminShell>
  )
}
