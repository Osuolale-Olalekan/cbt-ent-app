import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import SuperAdminShell from '@/components/admin/SuperAdminShell'
import { Card, CardHeader, Badge, StatCard, Table, Th, Td, Tr } from '@/components/ui'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const PLAN_COLOR: Record<string, 'purple' | 'blue' | 'green' | 'gray'> = {
  enterprise: 'purple', professional: 'blue', starter: 'green', free: 'gray',
}

export default async function OrgDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireRole(['super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const org = await prisma.organization.findUnique({
    where: { id },

    include: {
      _count: { select: { users: true, exams: true } },
      subscriptions: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
  })

  if (!org) notFound()

  const [userBreakdown, examStats, recentAudit] = await prisma.$transaction([
    prisma.user.groupBy({
      by: ['role'],
      where: { organizationId: id },
      _count: true,
    }),
    prisma.exam.aggregate({
      where: { organizationId: id },
      _count: true,
      _avg: { duration: true },
    }),
    prisma.auditLog.findMany({
      where: { organizationId: id },
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ])

  const roleMap = userBreakdown.reduce<Record<string, number>>((acc, r) => {
    acc[r.role] = r._count; return acc
  }, {})

  const settings = org.settings as Record<string, unknown>

  return (
    <SuperAdminShell title={org.name}>
      {/* Org header */}
      <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 mb-5">
        <div className="flex items-start justify-between flex-wrap gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Badge variant={PLAN_COLOR[org.plan] ?? 'gray'}>{org.plan}</Badge>
              <Badge variant={org.isActive ? 'green' : 'red'}>{org.isActive ? 'Active' : 'Disabled'}</Badge>
              <span className="text-xs font-mono text-[#6b7494] bg-[#0f1320] px-2 py-0.5 rounded">/{org.slug}</span>
            </div>
            <h2 className="text-xl font-bold text-[#e8eaf0]">{org.name}</h2>
            <p className="text-xs text-[#6b7494] mt-1">
              Created {new Date(org.createdAt).toLocaleDateString('en-NG', { year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-colors ${
              org.isActive
                ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
            }`}>
              {org.isActive ? 'Disable Org' : 'Enable Org'}
            </button>
            <button className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-lg transition-colors">
              Upgrade Plan
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Max Students',  value: org.maxStudents },
            { label: 'Plan Expires',  value: org.planExpiresAt ? new Date(org.planExpiresAt).toLocaleDateString('en-NG') : 'Active' },
            { label: 'Self-Register', value: settings.allowSelfRegistration !== false ? 'Yes' : 'No' },
            { label: 'Org ID',        value: org.id.slice(0, 8) + '...' },
          ].map((s) => (
            <div key={s.label} className="bg-[#0f1320] rounded-lg p-3">
              <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-0.5">{s.label}</p>
              <p className="text-sm font-semibold text-[#e8eaf0] font-mono truncate">{String(s.value)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
        <StatCard label="Total Users"  value={org._count.users}                color="blue"   />
        <StatCard label="Students"     value={roleMap.student ?? 0}            color="green"  />
        <StatCard label="Exams"        value={org._count.exams}                color="purple" />
        <StatCard label="Avg Duration" value={`${Math.round(examStats._avg.duration ?? 0)}m`} color="amber" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* User breakdown */}
        <Card>
          <CardHeader title="User Breakdown" />
          <div className="p-5 space-y-3">
            {[
              { role: 'student',     color: '#4f7cff', label: 'Students' },
              { role: 'admin',       color: '#22d3a0', label: 'Admins' },
              { role: 'examiner',    color: '#f59e0b', label: 'Examiners' },
              { role: 'invigilator', color: '#a78bfa', label: 'Invigilators' },
            ].map((r) => {
              const count = roleMap[r.role] ?? 0
              const max   = org._count.users
              return (
                <div key={r.role} className="flex items-center gap-3">
                  <span className="text-xs text-[#9aa3c0] w-24 text-right">{r.label}</span>
                  <div className="flex-1 h-2 bg-[#1e2640] rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${max > 0 ? (count / max) * 100 : 0}%`, background: r.color }} />
                  </div>
                  <span className="text-xs font-bold text-[#e8eaf0] w-8 text-right">{count}</span>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Subscription history */}
        <Card>
          <CardHeader title="Subscription History" />
          <div>
            {org.subscriptions.length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-8">No subscriptions</p>
            ) : (
              org.subscriptions.map((sub) => (
                <div key={sub.id} className="px-5 py-3.5 border-b border-[#2a3350] last:border-0 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <Badge variant={PLAN_COLOR[sub.plan] ?? 'gray'}>{sub.plan}</Badge>
                      <Badge variant={sub.provider === 'paystack' ? 'green' : 'blue'}>{sub.provider}</Badge>
                    </div>
                    <p className="text-[10px] text-[#6b7494]">
                      {new Date(sub.currentPeriodStart).toLocaleDateString('en-NG')} –{' '}
                      {new Date(sub.currentPeriodEnd).toLocaleDateString('en-NG')}
                    </p>
                  </div>
                  <Badge variant={sub.status === 'active' ? 'green' : sub.status === 'cancelled' ? 'red' : 'amber'}>
                    {sub.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Recent audit log */}
        <Card className="lg:col-span-2">
          <CardHeader title="Recent Audit Activity" />
          <Table>
            <thead>
              <tr>
                <Th>Action</Th><Th>Resource</Th><Th>User</Th><Th>Timestamp</Th>
              </tr>
            </thead>
            <tbody>
              {recentAudit.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-8 text-sm text-[#6b7494]">No activity yet</td></tr>
              ) : (
                recentAudit.map((log) => (
                  <Tr key={log.id}>
                    <Td>
                      <span className="font-mono text-xs text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded">
                        {log.action}
                      </span>
                    </Td>
                    <Td>
                      <span className="text-xs text-[#9aa3c0]">{log.resource}</span>
                      {log.resourceId && (
                        <span className="text-[10px] text-[#6b7494] font-mono ml-1">
                          {log.resourceId.slice(0, 8)}
                        </span>
                      )}
                    </Td>
                    <Td><span className="text-xs text-[#9aa3c0]">{log.user.fullName}</span></Td>
                    <Td>
                      <span className="text-xs text-[#6b7494]">
                        {new Date(log.createdAt).toLocaleString('en-NG')}
                      </span>
                    </Td>
                  </Tr>
                ))
              )}
            </tbody>
          </Table>
        </Card>
      </div>
    </SuperAdminShell>
  )
}
