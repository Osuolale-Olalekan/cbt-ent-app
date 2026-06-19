import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { StatCard, Card, CardHeader, Badge, ProgressBar } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

async function getDashboardData(orgId: string) {
  const [
    activeExams,
    activeSessions,
    totalExamsThisMonth,
    flaggedSessions,
    recentExams,
    recentViolations,
    passRateData,
  ] = await Promise.all([
    prisma.exam.count({ where: { organizationId: orgId, status: 'active' } }),
    prisma.examSession.count({ where: { exam: { organizationId: orgId }, isSubmitted: false } }),
    prisma.exam.count({
      where: {
        organizationId: orgId,
        createdAt: { gte: new Date(new Date().setDate(1)) },
      },
    }),
    prisma.examSession.count({
      where: {
        exam: { organizationId: orgId },
        violations: { isEmpty: false },
        isSubmitted: false,
      },
    }),
    prisma.exam.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        _count: { select: { enrollments: true, sessions: true } },
      },
    }),
    prisma.examSession.findMany({
      where: {
        exam: { organizationId: orgId },
        violations: { isEmpty: false },
      },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { user: { select: { fullName: true } }, exam: { select: { title: true } } },
    }),
    prisma.result.groupBy({
      by: ['examId'],
      where: {
        exam: { organizationId: orgId },
        isVoided: false,
        resultReleasedAt: { not: null },
      },
      _count: { id: true },
      _avg: { percentage: true },
    }),
  ])

  const avgPassRate = passRateData.length > 0
    ? passRateData.reduce((sum, r) => sum + (r._avg.percentage ?? 0), 0) / passRateData.length
    : 0

  return {
    activeExams,
    activeSessions,
    totalExamsThisMonth,
    flaggedSessions,
    recentExams,
    recentViolations,
    avgPassRate: Math.round(avgPassRate),
  }
}

export default async function AdminDashboardPage() {
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const data = await getDashboardData(user.orgId)

  const statusColor = (status: string) => {
    switch (status) {
      case 'active': return 'green'
      case 'scheduled': return 'blue'
      case 'ended': return 'amber'
      case 'draft': return 'gray'
      case 'cancelled': return 'red'
      default: return 'gray'
    }
  }

  return (
    <AdminShell
      title="Dashboard"
      actions={
        <Link href="/admin/exams/new">
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Exam
          </button>
        </Link>
      }
    >
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <StatCard label="Active Exams" value={data.activeExams} color="green" changeDir="up" change="live" />
        <StatCard label="Students Online" value={data.activeSessions} color="blue" changeDir="up" change="right now" />
        <StatCard label="Exams This Month" value={data.totalExamsThisMonth} color="purple" />
        <StatCard label="Flagged Sessions" value={data.flaggedSessions} color="red" changeDir={data.flaggedSessions > 0 ? 'down' : 'neutral'} change="needs review" />
        <StatCard label="Avg Pass Rate" value={`${data.avgPassRate}%`} color="amber" />
        <StatCard label="Question Banks" value="Active" color="cyan" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Recent Exams */}
        <Card>
          <CardHeader title="Recent Exams">
            <Link href="/admin/exams" className="text-xs text-blue-400 hover:text-blue-300">View all →</Link>
          </CardHeader>
          <div>
            {data.recentExams.length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-8">No exams yet</p>
            ) : (
              data.recentExams.map((exam) => (
                <Link key={exam.id} href={`/admin/exams/${exam.id}`}>
                  <div className="flex items-center gap-3 px-5 py-3.5 border-b border-[#2a3350] hover:bg-[#0f1320] transition-colors last:border-0 cursor-pointer">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#e8eaf0] truncate">{exam.title}</p>
                      <p className="text-xs text-[#6b7494] mt-0.5">
                        {exam._count.enrollments} enrolled · {exam._count.sessions} sessions · {exam.duration}min
                      </p>
                    </div>
                    <Badge variant={statusColor(exam.status) as any}>{exam.status}</Badge>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>

        {/* Violation Stream */}
        <Card>
          <CardHeader title="Recent Violations">
            <Link href="/admin/live" className="text-xs text-blue-400 hover:text-blue-300">Live monitor →</Link>
          </CardHeader>
          <div className="p-5">
            {data.recentViolations.length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-4">No violations recorded</p>
            ) : (
              data.recentViolations.map((session, i) => {
                const violations = session.violations as Array<{
                  type: string; severity: string; timestamp: string
                }>
                const lastViolation = violations[violations.length - 1]
                if (!lastViolation) return null

                return (
                  <div key={i} className="flex items-start gap-3 pb-3 mb-3 border-b border-[#2a3350] last:border-0 last:mb-0 last:pb-0">
                    <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${lastViolation.severity === 'critical' ? 'bg-red-400 animate-pulse-red' : 'bg-amber-400'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-[#e8eaf0]">{session.user.fullName}</p>
                      <p className="text-xs text-[#6b7494] truncate">
                        {lastViolation.type.replace(/_/g, ' ')} · {session.exam.title}
                      </p>
                    </div>
                    <Badge variant={lastViolation.severity === 'critical' ? 'red' : 'amber'}>
                      {lastViolation.severity}
                    </Badge>
                  </div>
                )
              })
            )}
          </div>
        </Card>
      </div>
    </AdminShell>
  )
}
