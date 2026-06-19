import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Badge, ProgressBar, Table, Th, Td, Tr } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: { examId?: string; page?: string }
}) {
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const { examId, page: pageStr } = searchParams
  const page = parseInt(pageStr ?? '1', 10)
  const limit = 50

  // Fetch available exams for the selector
  const exams = await prisma.exam.findMany({
    where: { organizationId: user.orgId, status: { in: ['active', 'ended'] } },
    select: { id: true, title: true, status: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })

  let results = null
  let total = 0
  let examInfo = null

  if (examId) {
    examInfo = await prisma.exam.findUnique({
      where: { id: examId, organizationId: user.orgId },
      select: { title: true, totalMarks: true, passMark: true },
    })
    if (examInfo) {
      ;[results, total] = await prisma.$transaction([
        prisma.result.findMany({
          where: { examId, isVoided: false },
          include: {
            user: { select: { fullName: true, email: true, studentId: true } },
            session: {
              select: {
                startTime: true, endTime: true,
                tabSwitchCount: true, violations: true, submitTrigger: true,
              },
            },
          },
          orderBy: { percentage: 'desc' },
          take: limit,
          skip: (page - 1) * limit,
        }),
        prisma.result.count({ where: { examId, isVoided: false } }),
      ])
    }
  }

  const gradeColor = (grade: string | null) => {
    if (!grade) return 'text-[#6b7494]'
    const g = grade.toUpperCase()
    if (g.startsWith('A')) return 'text-emerald-400'
    if (g.startsWith('B')) return 'text-blue-400'
    if (g.startsWith('C')) return 'text-amber-400'
    return 'text-red-400'
  }

  return (
    <AdminShell
      title="Results & Grading"
      actions={
        examId ? (
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm font-medium rounded-lg hover:bg-[#252d4a] transition-colors">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Export Excel
          </button>
        ) : null
      }
    >
      {/* Exam selector */}
      <Card className="mb-5">
        <div className="p-5">
          <label className="block text-xs font-semibold text-[#9aa3c0] mb-2">Select Exam</label>
          <div className="flex gap-3 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <select
                defaultValue={examId ?? ''}
                onChange={(e) => {
                  if (e.target.value) {
                    window.location.href = `/admin/results?examId=${e.target.value}`
                  }
                }}
                className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500"
              >
                <option value="">-- Select an exam --</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>{e.title} ({e.status})</option>
                ))}
              </select>
            </div>
            {examId && (
              <Link href={`/admin/exams/${examId}/release-results`}>
                <button className="px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-sm rounded-lg hover:bg-emerald-500/20 transition-colors">
                  Release Results
                </button>
              </Link>
            )}
          </div>
        </div>
      </Card>

      {results && examInfo && (
        <>
          {/* Summary stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            {[
              { label: 'Total Students', value: total },
              {
                label: 'Pass Rate',
                value: `${Math.round(results.filter((r) => r.percentage >= examInfo.passMark).length / Math.max(1, results.length) * 100)}%`,
              },
              {
                label: 'Avg Score',
                value: `${Math.round(results.reduce((s, r) => s + r.percentage, 0) / Math.max(1, results.length))}%`,
              },
              { label: 'Flagged', value: results.filter((r) => r.isFlagged).length },
            ].map((s) => (
              <div key={s.label} className="bg-[#141929] border border-[#2a3350] rounded-xl p-4">
                <p className="text-xs text-[#6b7494] uppercase tracking-wider mb-1">{s.label}</p>
                <p className="text-xl font-bold text-[#e8eaf0]">{s.value}</p>
              </div>
            ))}
          </div>

          <Card>
            <CardHeader title={examInfo.title} subtitle={`${total} results · Pass mark: ${examInfo.passMark}%`} />
            <Table>
              <thead>
                <tr>
                  <Th>Student</Th>
                  <Th>Score</Th>
                  <Th>Percentage</Th>
                  <Th>Grade</Th>
                  <Th>Rank</Th>
                  <Th>Status</Th>
                  <Th>Violations</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <Tr key={result.id}>
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                          {result.user.fullName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                        <div>
                          <p className="text-[#e8eaf0] font-medium text-xs">{result.user.fullName}</p>
                          <p className="text-[10px] text-[#6b7494]">{result.user.studentId ?? result.user.email}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <span className="font-mono text-xs font-semibold text-[#e8eaf0]">
                        {result.score}/{examInfo.totalMarks}
                      </span>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2 min-w-[80px]">
                        <ProgressBar value={result.percentage} />
                        <span className="text-xs w-9 text-right">{Math.round(result.percentage)}%</span>
                      </div>
                    </Td>
                    <Td>
                      <span className={`text-base font-bold ${gradeColor(result.grade)}`}>
                        {result.grade ?? '—'}
                      </span>
                    </Td>
                    <Td>
                      <span className="text-xs text-[#6b7494]">#{result.rank ?? '—'}</span>
                    </Td>
                    <Td>
                      <Badge variant={result.percentage >= examInfo.passMark ? 'green' : 'red'}>
                        {result.percentage >= examInfo.passMark ? 'Passed' : 'Failed'}
                      </Badge>
                    </Td>
                    <Td>
                      {result.isFlagged ? (
                        <Badge variant="red">Flagged</Badge>
                      ) : (
                        <Badge variant="green">Clean</Badge>
                      )}
                    </Td>
                    <Td>
                      <div className="flex gap-1.5">
                        <Link href={`/admin/results/${result.id}`}>
                          <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">
                            View
                          </button>
                        </Link>
                        {result.gradingStatus === 'partial' && (
                          <Link href={`/admin/results/${result.id}/grade`}>
                            <button className="px-2 py-1 text-[10px] bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded hover:bg-amber-500/20 transition-colors">
                              Grade
                            </button>
                          </Link>
                        )}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        </>
      )}

      {!examId && (
        <div className="text-center py-20 text-[#6b7494]">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="mx-auto mb-4 opacity-30">
            <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
          </svg>
          <p className="text-sm">Select an exam above to view results</p>
        </div>
      )}
    </AdminShell>
  )
}
