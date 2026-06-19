import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import SuperAdminShell from '@/components/admin/SuperAdminShell'
import { Card, CardHeader, Badge, StatCard, Table, Th, Td, Tr } from '@/components/ui'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function SuperAdminBillingPage() {
  const user = await requireRole(['super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [allSubs, planCounts, recentSubs] = await prisma.$transaction([
    prisma.subscription.aggregate({ _count: true }),
    prisma.subscription.groupBy({
      by: ['plan', 'status'],
      _count: true,
    }),
    prisma.subscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        organization: { select: { name: true, slug: true } },
      },
    }),
  ])

  const activeByPlan = planCounts
    .filter((p) => p.status === 'active')
    .reduce<Record<string, number>>((acc, p) => {
      acc[p.plan] = p._count
      return acc
    }, {})

  // Rough MRR calculation
  const PRICES: Record<string, number> = {
    starter:      25000,
    professional: 80000,
    enterprise:   200000, // estimated
  }
  const mrr = Object.entries(activeByPlan).reduce(
    (sum, [plan, count]) => sum + (PRICES[plan] ?? 0) * count,
    0
  )

  return (
    <SuperAdminShell title="Subscriptions & Billing">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total Subscriptions" value={allSubs._count}                       color="purple" />
        <StatCard label="Active Paid Orgs"     value={Object.values(activeByPlan).reduce((a,b)=>a+b,0)} color="green" />
        <StatCard label="Est. MRR (NGN)"       value={`₦${(mrr / 1000).toFixed(0)}k`}     color="amber" />
        <StatCard label="Churn Risk"           value={planCounts.filter(p=>p.status==='cancelled').reduce((a,b)=>a+b._count,0)} color="red" />
      </div>

      {/* Plan breakdown */}
      <div className="grid md:grid-cols-4 gap-4 mb-5">
        {[
          { plan: 'free',         label: 'Free',         color: 'border-[#2a3350]',        textColor: 'text-[#6b7494]' },
          { plan: 'starter',      label: 'Starter',      color: 'border-emerald-500/30',   textColor: 'text-emerald-400' },
          { plan: 'professional', label: 'Professional', color: 'border-blue-500/30',      textColor: 'text-blue-400' },
          { plan: 'enterprise',   label: 'Enterprise',   color: 'border-violet-500/30',    textColor: 'text-violet-400' },
        ].map((item) => (
          <div key={item.plan} className={`bg-[#141929] border rounded-xl p-4 ${item.color}`}>
            <p className={`text-xs font-semibold mb-1 ${item.textColor}`}>{item.label}</p>
            <p className="text-2xl font-bold text-[#e8eaf0]">{activeByPlan[item.plan] ?? 0}</p>
            <p className="text-xs text-[#6b7494] mt-0.5">active orgs</p>
            {PRICES[item.plan] && (
              <p className="text-xs text-[#6b7494] mt-1">
                ₦{PRICES[item.plan].toLocaleString()}/mo
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Subscription records */}
      <Card>
        <CardHeader title="Recent Subscriptions" />
        <Table>
          <thead>
            <tr>
              <Th>Organization</Th>
              <Th>Plan</Th>
              <Th>Provider</Th>
              <Th>Status</Th>
              <Th>Period Start</Th>
              <Th>Period End</Th>
            </tr>
          </thead>
          <tbody>
            {recentSubs.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-10 text-sm text-[#6b7494]">No subscriptions yet</td>
              </tr>
            ) : (
              recentSubs.map((sub) => (
                <Tr key={sub.id}>
                  <Td>
                    <div>
                      <p className="text-xs font-semibold text-[#e8eaf0]">{sub.organization.name}</p>
                      <p className="text-[10px] text-[#6b7494] font-mono">{sub.organization.slug}</p>
                    </div>
                  </Td>
                  <Td>
                    <Badge variant={sub.plan === 'enterprise' ? 'purple' : sub.plan === 'professional' ? 'blue' : sub.plan === 'starter' ? 'green' : 'gray'}>
                      {sub.plan}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge variant={sub.provider === 'paystack' ? 'green' : 'blue'}>{sub.provider}</Badge>
                  </Td>
                  <Td>
                    <Badge variant={sub.status === 'active' ? 'green' : sub.status === 'cancelled' ? 'red' : 'amber'}>
                      {sub.status}
                    </Badge>
                  </Td>
                  <Td><span className="text-xs text-[#6b7494]">{new Date(sub.currentPeriodStart).toLocaleDateString('en-NG')}</span></Td>
                  <Td><span className="text-xs text-[#6b7494]">{new Date(sub.currentPeriodEnd).toLocaleDateString('en-NG')}</span></Td>
                </Tr>
              ))
            )}
          </tbody>
        </Table>
      </Card>
    </SuperAdminShell>
  )
}
