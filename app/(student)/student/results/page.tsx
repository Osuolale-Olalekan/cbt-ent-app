import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { Badge } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function StudentResultsPage() {
  const user = await requireRole(['student']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const results = await prisma.result.findMany({
    where: {
      userId: user.sub,
      isVoided: false,
      resultReleasedAt: { not: null, lte: new Date() },
    },
    include: {
      exam: { select: { id: true, title: true, passMark: true, totalMarks: true, examType: true } },
      certificate: { select: { id: true } },
    },
    orderBy: { createdAt: 'desc' },
  })

  const totalTaken   = results.length
  const totalPassed  = results.filter((r) => r.percentage >= r.exam.passMark).length
  const avgScore     = results.length > 0 ? Math.round(results.reduce((s, r) => s + r.percentage, 0) / results.length) : 0
  const bestGrade    = results.length > 0
    ? results.sort((a, b) => b.percentage - a.percentage)[0].grade
    : '—'

  return (
    <div className="min-h-screen bg-[#0a0d14]">
      <header className="bg-[#0f1320] border-b border-[#2a3350] px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <span className="text-sm font-bold text-[#e8eaf0]">ExamCore</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/dashboard" className="text-[#9aa3c0] hover:text-[#e8eaf0] transition-colors">Dashboard</Link>
          <Link href="/student/exams" className="text-[#9aa3c0] hover:text-[#e8eaf0] transition-colors">Exams</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-8">
        <h1 className="text-2xl font-bold text-[#e8eaf0] mb-6">My Results</h1>

        {/* Stats row */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Taken',   value: totalTaken,  color: 'blue'   },
            { label: 'Passed',  value: totalPassed, color: 'green'  },
            { label: 'Avg',     value: `${avgScore}%`, color: 'amber' },
            { label: 'Best Grade', value: bestGrade ?? '—', color: 'purple' },
          ].map((s) => (
            <div key={s.label} className={`bg-[#141929] border-t-2 border-[#2a3350] rounded-xl p-4 ${
              s.color === 'blue' ? 'border-t-blue-500' :
              s.color === 'green' ? 'border-t-emerald-500' :
              s.color === 'amber' ? 'border-t-amber-500' : 'border-t-violet-500'
            }`}>
              <p className="text-xs text-[#6b7494] uppercase tracking-wider mb-1">{s.label}</p>
              <p className="text-xl font-bold text-[#e8eaf0]">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Results list */}
        {results.length === 0 ? (
          <div className="text-center py-20 text-[#6b7494]">
            <p className="text-sm">No results available yet. Complete an exam to see your results here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((result) => {
              const passed = result.percentage >= result.exam.passMark
              return (
                <Link key={result.id} href={`/results/${result.id}`}>
                  <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 hover:border-[#3a4a6a] transition-all cursor-pointer group">
                    <div className="flex items-center gap-4">
                      {/* Grade badge */}
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                        passed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                      }`}>
                        {result.grade ?? (passed ? 'P' : 'F')}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#e8eaf0] truncate group-hover:text-blue-400 transition-colors">
                          {result.exam.title}
                        </p>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-xs text-[#6b7494]">
                            {result.score}/{result.exam.totalMarks} marks · {Math.round(result.percentage)}%
                          </span>
                          {result.rank && (
                            <span className="text-xs text-[#6b7494]">Rank #{result.rank}</span>
                          )}
                          <span className="text-xs text-[#6b7494]">
                            {new Date(result.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        {result.exam.examType === 'certification' && passed && result.certificate && (
                          <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                            🏆 Cert
                          </span>
                        )}
                        <Badge variant={passed ? 'green' : 'red'}>
                          {passed ? 'Passed' : 'Failed'}
                        </Badge>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6b7494" strokeWidth="2" className="group-hover:stroke-blue-400 transition-colors">
                          <polyline points="9 18 15 12 9 6"/>
                        </svg>
                      </div>
                    </div>

                    {/* Score bar */}
                    <div className="mt-3 h-1 bg-[#1e2640] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${result.percentage}%`,
                          background: passed ? '#22d3a0' : result.percentage >= 40 ? '#f59e0b' : '#ef4444',
                        }}
                      />
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
