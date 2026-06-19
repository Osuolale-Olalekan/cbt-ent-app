import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, StatCard } from '@/components/ui'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function AdminAnalyticsPage() {
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [
    totalStudents,
    totalExams,
    totalSessions,
    resultStats,
    recentResults,
    violationStats,
  ] = await prisma.$transaction([
    prisma.user.count({ where: { organizationId: user.orgId, role: 'student' } }),
    prisma.exam.count({ where: { organizationId: user.orgId } }),
    prisma.examSession.count({ where: { exam: { organizationId: user.orgId }, isSubmitted: true } }),
    prisma.result.aggregate({
      where: { exam: { organizationId: user.orgId }, isVoided: false, resultReleasedAt: { not: null } },
      _avg: { percentage: true, score: true },
      _count: { id: true },
    }),
    prisma.result.findMany({
      where: { exam: { organizationId: user.orgId }, isVoided: false },
      include: { exam: { select: { title: true, passMark: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.examSession.aggregate({
      where: { exam: { organizationId: user.orgId } },
      _sum: { tabSwitchCount: true },
    }),
  ])

  const avgPercentage = Math.round(resultStats._avg.percentage ?? 0)
  const totalResults  = resultStats._count.id

  // Build pass/fail data
  const passCount = recentResults.filter((r) => r.percentage >= (r.exam.passMark ?? 50)).length
  const passRate  = totalResults > 0
    ? Math.round((recentResults.filter((r) => r.percentage >= (r.exam.passMark ?? 50)).length / recentResults.length) * 100)
    : 0

  // Score distribution buckets (0-20, 21-40, 41-60, 61-80, 81-100)
  const BUCKETS = [
    { label: '0–20',   min: 0,  max: 20  },
    { label: '21–40',  min: 21, max: 40  },
    { label: '41–60',  min: 41, max: 60  },
    { label: '61–80',  min: 61, max: 80  },
    { label: '81–100', min: 81, max: 100 },
  ]

  const distribution = BUCKETS.map((b) => ({
    ...b,
    count: recentResults.filter((r) => r.percentage >= b.min && r.percentage <= b.max).length,
  }))
  const maxCount = Math.max(...distribution.map((d) => d.count), 1)

  // Grade distribution
  const gradeMap = recentResults.reduce<Record<string, number>>((acc, r) => {
    const g = r.grade ?? 'F'
    acc[g] = (acc[g] ?? 0) + 1
    return acc
  }, {})

  return (
    <AdminShell title="Analytics & Reporting">
      {/* Top metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total Students"   value={totalStudents}    color="blue"   changeDir="neutral" />
        <StatCard label="Exams Created"    value={totalExams}       color="purple" changeDir="neutral" />
        <StatCard label="Submissions"      value={totalSessions}    color="green"  changeDir="neutral" />
        <StatCard label="Avg Score"        value={`${avgPercentage}%`} color="amber" changeDir={avgPercentage >= 60 ? 'up' : 'down'} change={avgPercentage >= 60 ? 'above pass mark' : 'below pass mark'} />
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mb-5">
        {/* Score distribution bar chart */}
        <Card>
          <CardHeader title="Score Distribution" subtitle="Last 10 submitted results" />
          <div className="p-5">
            <div className="flex items-end gap-3 h-36">
              {distribution.map((b) => (
                <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5">
                  <span className="text-xs text-[#6b7494]">{b.count}</span>
                  <div
                    className="w-full rounded-t-md transition-all duration-700"
                    style={{
                      height: `${(b.count / maxCount) * 100}%`,
                      minHeight: b.count > 0 ? 8 : 2,
                      background: b.min >= 61
                        ? 'linear-gradient(to top, #22d3a0, #22d3ee)'
                        : b.min >= 41
                        ? 'linear-gradient(to top, #f59e0b, #fbbf24)'
                        : 'linear-gradient(to top, #ef4444, #f87171)',
                    }}
                  />
                  <span className="text-[10px] text-[#6b7494] text-center">{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Pass / Fail donut */}
        <Card>
          <CardHeader title="Pass / Fail Rate" subtitle="Based on released results" />
          <div className="p-5 flex items-center gap-8 justify-center">
            <svg width="110" height="110" viewBox="0 0 110 110">
              <circle cx="55" cy="55" r="42" fill="none" stroke="#1e2640" strokeWidth="18" />
              {passRate > 0 && (
                <circle
                  cx="55" cy="55" r="42" fill="none"
                  stroke="#22d3a0" strokeWidth="18"
                  strokeDasharray={`${(passRate / 100) * 264} 264`}
                  strokeDashoffset="66"
                  strokeLinecap="round"
                />
              )}
              {100 - passRate > 0 && (
                <circle
                  cx="55" cy="55" r="42" fill="none"
                  stroke="#ef4444" strokeWidth="18"
                  strokeDasharray={`${((100 - passRate) / 100) * 264} 264`}
                  strokeDashoffset={`${-(passRate / 100) * 264 + 66}`}
                  strokeLinecap="round"
                />
              )}
              <text x="55" y="58" textAnchor="middle" fill="#e8eaf0" fontSize="16" fontWeight="700" fontFamily="sans-serif">
                {passRate}%
              </text>
            </svg>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-sm bg-emerald-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-[#9aa3c0] font-medium">Passed</p>
                  <p className="text-sm font-bold text-[#e8eaf0]">{passCount} / {recentResults.length}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-sm bg-red-400 flex-shrink-0" />
                <div>
                  <p className="text-xs text-[#9aa3c0] font-medium">Failed</p>
                  <p className="text-sm font-bold text-[#e8eaf0]">{recentResults.length - passCount} / {recentResults.length}</p>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Grade breakdown */}
        <Card>
          <CardHeader title="Grade Breakdown" />
          <div className="p-5 space-y-3">
            {Object.entries(gradeMap).length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-4">No graded results yet</p>
            ) : (
              Object.entries(gradeMap)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([grade, count]) => {
                  const pct = Math.round((count / recentResults.length) * 100)
                  return (
                    <div key={grade} className="flex items-center gap-3">
                      <span className="w-8 text-sm font-bold text-[#e8eaf0]">{grade}</span>
                      <div className="flex-1 h-2 bg-[#1e2640] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: grade.startsWith('A') ? '#22d3a0'
                              : grade.startsWith('B') ? '#4f7cff'
                              : grade.startsWith('C') ? '#f59e0b'
                              : '#ef4444',
                          }}
                        />
                      </div>
                      <span className="text-xs text-[#6b7494] w-16 text-right">{count} ({pct}%)</span>
                    </div>
                  )
                })
            )}
          </div>
        </Card>

        {/* Integrity report */}
        <Card>
          <CardHeader title="Integrity Report" />
          <div className="p-5 space-y-4">
            {[
              {
                label: 'Total Tab Switches',
                value: violationStats._sum.tabSwitchCount ?? 0,
                icon: '⚠',
                color: 'text-amber-400',
              },
              {
                label: 'Flagged Sessions',
                value: recentResults.filter((r) => r.isFlagged).length,
                icon: '🚩',
                color: 'text-red-400',
              },
              {
                label: 'Clean Sessions',
                value: recentResults.filter((r) => !r.isFlagged).length,
                icon: '✓',
                color: 'text-emerald-400',
              },
              {
                label: 'Sessions Analyzed',
                value: recentResults.length,
                icon: '📊',
                color: 'text-blue-400',
              },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-2 border-b border-[#2a3350] last:border-0">
                <div className="flex items-center gap-2">
                  <span className="text-base">{item.icon}</span>
                  <span className="text-sm text-[#9aa3c0]">{item.label}</span>
                </div>
                <span className={`text-lg font-bold ${item.color}`}>{item.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AdminShell>
  )
}
