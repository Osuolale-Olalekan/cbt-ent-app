import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import SuperAdminShell from '@/components/admin/SuperAdminShell'
import { Card, CardHeader, Badge, StatCard, Table, Th, Td, Tr } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function SuperAdminDashboard() {
  const user = await requireRole(['super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [
    totalOrgs,
    activeOrgs,
    totalUsers,
    totalExams,
    totalSessions,
    recentOrgs,
    planBreakdown,
  ] = await prisma.$transaction([
    prisma.organization.count(),
    prisma.organization.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.exam.count(),
    prisma.examSession.count({ where: { isSubmitted: true } }),
    prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        _count: { select: { users: true, exams: true } },
      },
    }),
    prisma.organization.groupBy({
      by: ['plan'],
      _count: true,
    }),
  ])

  const planMap = planBreakdown.reduce<Record<string, number>>((acc, p) => {
    acc[p.plan] = p._count
    return acc
  }, {})

  const planColor = (plan: string) => {
    switch (plan) {
      case 'enterprise':    return 'purple'
      case 'professional':  return 'blue'
      case 'starter':       return 'green'
      default:              return 'gray'
    }
  }

  return (
    <SuperAdminShell title="Platform Dashboard">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <StatCard label="Total Orgs"     value={totalOrgs}    color="purple" />
        <StatCard label="Active Orgs"    value={activeOrgs}   color="green"  />
        <StatCard label="Total Users"    value={totalUsers}   color="blue"   />
        <StatCard label="Total Exams"    value={totalExams}   color="amber"  />
        <StatCard label="Submissions"    value={totalSessions} color="cyan"  />
        <StatCard label="MRR"            value="₦0"           color="red"    />
      </div>

      <div className="grid lg:grid-cols-3 gap-5 mb-5">
        {/* Plan distribution */}
        <Card>
          <CardHeader title="Plan Distribution" />
          <div className="p-5 space-y-3">
            {['enterprise', 'professional', 'starter', 'free'].map((plan) => (
              <div key={plan} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={planColor(plan) as any}>{plan}</Badge>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-1.5 bg-[#1e2640] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${((planMap[plan] ?? 0) / Math.max(totalOrgs, 1)) * 100}%`,
                        background: plan === 'enterprise' ? '#a78bfa' : plan === 'professional' ? '#4f7cff' : plan === 'starter' ? '#22d3a0' : '#3a4a6a',
                      }}
                    />
                  </div>
                  <span className="text-sm font-bold text-[#e8eaf0] w-4 text-right">{planMap[plan] ?? 0}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Quick actions */}
        <Card className="lg:col-span-2">
          <CardHeader title="Quick Actions" />
          <div className="p-5 grid grid-cols-2 gap-3">
            {[
              { label: 'New Organization',    href: '/super-admin/organizations/new',  color: 'bg-violet-600 hover:bg-violet-700 text-white' },
              { label: 'View All Orgs',       href: '/super-admin/organizations',       color: 'bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] hover:bg-[#252d4a]' },
              { label: 'Global Analytics',    href: '/super-admin/analytics',           color: 'bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] hover:bg-[#252d4a]' },
              { label: 'Billing & Revenue',   href: '/super-admin/billing',             color: 'bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] hover:bg-[#252d4a]' },
            ].map((a) => (
              <Link key={a.href} href={a.href}>
                <button className={`w-full py-3 text-sm font-semibold rounded-xl transition-colors ${a.color}`}>
                  {a.label}
                </button>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Recent organizations */}
      <Card>
        <CardHeader title="Recent Organizations">
          <Link href="/super-admin/organizations" className="text-xs text-violet-400">View all →</Link>
        </CardHeader>
        <Table>
          <thead>
            <tr>
              <Th>Organization</Th>
              <Th>Plan</Th>
              <Th>Users</Th>
              <Th>Exams</Th>
              <Th>Status</Th>
              <Th>Joined</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {recentOrgs.map((org) => (
              <Tr key={org.id}>
                <Td>
                  <div>
                    <p className="text-xs font-semibold text-[#e8eaf0]">{org.name}</p>
                    <p className="text-[10px] text-[#6b7494] font-mono">{org.slug}</p>
                  </div>
                </Td>
                <Td><Badge variant={planColor(org.plan) as any}>{org.plan}</Badge></Td>
                <Td><span className="text-xs text-[#9aa3c0]">{org._count.users}</span></Td>
                <Td><span className="text-xs text-[#9aa3c0]">{org._count.exams}</span></Td>
                <Td><Badge variant={org.isActive ? 'green' : 'red'}>{org.isActive ? 'Active' : 'Disabled'}</Badge></Td>
                <Td>
                  <span className="text-xs text-[#6b7494]">
                    {new Date(org.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: '2-digit' })}
                  </span>
                </Td>
                <Td>
                  <Link href={`/super-admin/organizations/${org.id}`}>
                    <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">
                      Manage
                    </button>
                  </Link>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </SuperAdminShell>
  )
}
