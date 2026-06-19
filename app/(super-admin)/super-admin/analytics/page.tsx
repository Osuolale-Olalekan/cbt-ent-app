import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import SuperAdminShell from '@/components/admin/SuperAdminShell'
import { Card, CardHeader, StatCard } from '@/components/ui'
import { writeAnalyticsSnapshot } from '@/actions/analytics'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function SuperAdminAnalyticsPage() {
  const user = await requireRole(['super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  // Aggregate platform-wide metrics
  const [
    orgStats,
    userStats,
    examStats,
    resultStats,
    recentSnapshots,
    topOrgs,
  ] = await prisma.$transaction([
    prisma.organization.aggregate({ _count: true }),
    prisma.user.groupBy({ by: ['role'], _count: true }),
    prisma.exam.aggregate({ _count: true, _avg: { duration: true } }),
    prisma.result.aggregate({
      where: { isVoided: false },
      _count: true,
      _avg: { percentage: true },
    }),
    // Most recent snapshot per org (last 30 days)
    prisma.analyticsSnapshot.findMany({
      orderBy: { date: 'desc' },
      take: 30,
      select: { date: true, data: true, organizationId: true },
    }),
    // Top 5 orgs by exam count
    prisma.organization.findMany({
      include: { _count: { select: { exams: true, users: true } } },
      orderBy: { exams: { _count: 'desc' } },
      take: 5,
    }),
  ])

  const userRoleMap = userStats.reduce<Record<string, number>>((acc, r) => {
    acc[r.role] = r._count
    return acc
  }, {})

  const avgScore = Math.round(resultStats._avg.percentage ?? 0)

  // Group snapshots by date for trend data
  const snapshotsByDate = recentSnapshots.reduce<Record<string, {
    totalSessions: number; avgScore: number; count: number
  }>>((acc, s) => {
    const date = new Date(s.date).toISOString().split('T')[0]
    const data = s.data as Record<string, number>
    if (!acc[date]) acc[date] = { totalSessions: 0, avgScore: 0, count: 0 }
    acc[date].totalSessions += data.totalSessions ?? 0
    acc[date].avgScore += data.avgScore ?? 0
    acc[date].count++
    return acc
  }, {})

  const trend = Object.entries(snapshotsByDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, d]) => ({
      date,
      sessions: d.totalSessions,
      avgScore: Math.round(d.avgScore / Math.max(1, d.count)),
    }))

  const maxSessions = Math.max(...trend.map((t) => t.sessions), 1)

  return (
    <SuperAdminShell title="Global Analytics">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Organizations" value={orgStats._count}          color="purple" />
        <StatCard label="Total Students" value={userRoleMap.student ?? 0} color="blue"   />
        <StatCard label="Total Exams"   value={examStats._count}          color="green"  />
        <StatCard label="Platform Avg Score" value={`${avgScore}%`}      color="amber"  />
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mb-5">
        {/* Submission trend */}
        <Card>
          <CardHeader title="Exam Submissions (Last 14 Days)" />
          <div className="p-5">
            {trend.length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-8">No snapshot data yet</p>
            ) : (
              <div className="flex items-end gap-1.5 h-28">
                {trend.map((t) => (
                  <div key={t.date} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-[9px] text-[#6b7494]">{t.sessions}</span>
                    <div
                      className="w-full rounded-t transition-all"
                      style={{
                        height: `${(t.sessions / maxSessions) * 100}%`,
                        minHeight: t.sessions > 0 ? 6 : 2,
                        background: 'linear-gradient(to top, #a78bfa, #4f7cff)',
                      }}
                    />
                    <span className="text-[8px] text-[#6b7494] rotate-0">{t.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* User breakdown */}
        <Card>
          <CardHeader title="User Breakdown (Platform-Wide)" />
          <div className="p-5 space-y-3">
            {[
              { role: 'student',     color: '#4f7cff', label: 'Students' },
              { role: 'admin',       color: '#22d3a0', label: 'Admins' },
              { role: 'examiner',    color: '#f59e0b', label: 'Examiners' },
              { role: 'invigilator', color: '#a78bfa', label: 'Invigilators' },
            ].map((r) => {
              const count = userRoleMap[r.role] ?? 0
              const total = Object.values(userRoleMap).reduce((a, b) => a + b, 0)
              const pct   = total > 0 ? Math.round((count / total) * 100) : 0
              return (
                <div key={r.role} className="flex items-center gap-3">
                  <span className="text-xs text-[#9aa3c0] w-24 text-right">{r.label}</span>
                  <div className="flex-1 h-2 bg-[#1e2640] rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: r.color }} />
                  </div>
                  <span className="text-xs font-bold text-[#e8eaf0] w-10">{count}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {/* Top orgs table */}
      <Card>
        <CardHeader title="Most Active Organizations" />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {['Rank', 'Organization', 'Plan', 'Exams', 'Users', 'Status'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-[#6b7494] uppercase tracking-wider bg-[#0f1320] border-b border-[#2a3350]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topOrgs.map((org, i) => (
                <tr key={org.id} className="hover:bg-[#0f1320] transition-colors">
                  <td className="px-4 py-3 text-xs text-[#6b7494] border-b border-[#2a3350]">#{i + 1}</td>
                  <td className="px-4 py-3 border-b border-[#2a3350]">
                    <p className="text-xs font-semibold text-[#e8eaf0]">{org.name}</p>
                    <p className="text-[10px] font-mono text-[#6b7494]">{org.slug}</p>
                  </td>
                  <td className="px-4 py-3 border-b border-[#2a3350]">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                      org.plan === 'enterprise' ? 'bg-violet-500/10 text-violet-400' :
                      org.plan === 'professional' ? 'bg-blue-500/10 text-blue-400' :
                      org.plan === 'starter' ? 'bg-emerald-500/10 text-emerald-400' :
                      'bg-[#1e2640] text-[#6b7494]'
                    }`}>
                      {org.plan}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#9aa3c0] border-b border-[#2a3350]">{org._count.exams}</td>
                  <td className="px-4 py-3 text-xs text-[#9aa3c0] border-b border-[#2a3350]">{org._count.users}</td>
                  <td className="px-4 py-3 border-b border-[#2a3350]">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      org.isActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                    }`}>
                      {org.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </SuperAdminShell>
  )
}
