import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, Badge, Button } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function AdminExamsPage({
  searchParams,
}: {
  searchParams: { status?: string; page?: string }
}) {
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const status = searchParams.status
  const page = parseInt(searchParams.page ?? '1', 10)
  const limit = 20

  const where: Record<string, unknown> = { organizationId: user.orgId }
  if (status && status !== 'all') where.status = status

  const [exams, total] = await prisma.$transaction([
    prisma.exam.findMany({
      where,
      include: {
        creator: { select: { fullName: true } },
        _count: { select: { questions: true, sessions: true, enrollments: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.exam.count({ where }),
  ])

  const statusColor = (s: string) => {
    switch (s) {
      case 'active': return 'green'
      case 'scheduled': return 'blue'
      case 'ended': return 'amber'
      case 'draft': return 'gray'
      case 'cancelled': return 'red'
      default: return 'gray'
    }
  }

  const proctorColor = (p: string) => {
    switch (p) {
      case 'full': return 'purple'
      case 'ai': return 'blue'
      case 'basic': return 'amber'
      default: return 'gray'
    }
  }

  const TABS = ['all', 'active', 'scheduled', 'draft', 'ended', 'cancelled']

  return (
    <AdminShell
      title="Exam Management"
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
      {/* Status filter tabs */}
      <div className="flex gap-1 bg-[#151b2e] border border-[#2a3350] rounded-lg p-1 mb-5 flex-wrap">
        {TABS.map((tab) => (
          <Link key={tab} href={`/admin/exams${tab === 'all' ? '' : `?status=${tab}`}`}>
            <button className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-all ${
              (status ?? 'all') === tab
                ? 'bg-[#141929] text-[#e8eaf0] shadow-sm'
                : 'text-[#6b7494] hover:text-[#9aa3c0]'
            }`}>
              {tab}
            </button>
          </Link>
        ))}
      </div>

      <div className="space-y-3">
        {exams.length === 0 ? (
          <div className="text-center py-16 text-[#6b7494]">
            <p className="text-sm">No exams found. <Link href="/admin/exams/new" className="text-blue-400">Create one →</Link></p>
          </div>
        ) : (
          exams.map((exam) => (
            <Card key={exam.id} hover>
              <div className="p-5 flex items-start gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <Badge variant={statusColor(exam.status) as any}>{exam.status}</Badge>
                    <Badge variant="gray">{exam.examType}</Badge>
                    <Badge variant={proctorColor(exam.proctoringLevel) as any}>
                      {exam.proctoringLevel} proctoring
                    </Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-[#e8eaf0] mb-1 truncate">{exam.title}</h3>
                  <div className="flex items-center gap-4 text-xs text-[#6b7494] flex-wrap">
                    {exam.startTime && (
                      <span>📅 {new Date(exam.startTime).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })} · {new Date(exam.startTime).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                    <span>{exam._count.questions} questions</span>
                    <span>{exam.duration} min</span>
                    <span>Pass: {exam.passMark}%</span>
                    <span>By {exam.creator.fullName}</span>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  <p className="text-2xl font-bold text-[#e8eaf0]">{exam._count.enrollments}</p>
                  <p className="text-xs text-[#6b7494]">enrolled</p>
                </div>

                <div className="flex flex-col gap-2 flex-shrink-0">
                  {exam.status === 'active' && (
                    <Link href={`/admin/live?examId=${exam.id}`}>
                      <button className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 text-xs font-medium rounded-lg transition-colors w-full justify-center">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-dot" />
                        Live
                      </button>
                    </Link>
                  )}
                  <Link href={`/admin/exams/${exam.id}`}>
                    <button className="px-3 py-1.5 bg-[#1e2640] hover:bg-[#252d4a] text-[#9aa3c0] border border-[#2a3350] text-xs font-medium rounded-lg transition-colors w-full">
                      Manage
                    </button>
                  </Link>
                  <Link href={`/admin/results?examId=${exam.id}`}>
                    <button className="px-3 py-1.5 bg-transparent hover:bg-[#141929] text-[#6b7494] border border-[#2a3350] text-xs font-medium rounded-lg transition-colors w-full">
                      Results
                    </button>
                  </Link>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-between mt-5 text-sm text-[#6b7494]">
          <span>Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={`/admin/exams?${status ? `status=${status}&` : ''}page=${page - 1}`}>
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg text-xs hover:bg-[#252d4a] transition-colors">← Prev</button>
              </Link>
            )}
            {page * limit < total && (
              <Link href={`/admin/exams?${status ? `status=${status}&` : ''}page=${page + 1}`}>
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg text-xs hover:bg-[#252d4a] transition-colors">Next →</button>
              </Link>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  )
}
