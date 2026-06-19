import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { Card, Badge } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function StudentExamsPage() {
  const user = await requireRole(['student']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [activeExams, scheduledExams, completedExams] = await Promise.all([
    prisma.exam.findMany({
      where: {
        organizationId: user.orgId,
        status: 'active',
        enrollments: { some: { userId: user.sub } },
      },
      orderBy: { startTime: 'asc' },
    }),
    prisma.exam.findMany({
      where: {
        organizationId: user.orgId,
        status: 'scheduled',
        enrollments: { some: { userId: user.sub } },
      },
      orderBy: { startTime: 'asc' },
    }),
    prisma.exam.findMany({
      where: {
        organizationId: user.orgId,
        status: { in: ['ended', 'cancelled'] },
        enrollments: { some: { userId: user.sub } },
      },
      orderBy: { endTime: 'desc' },
      take: 10,
    }),
  ])

  const ExamCard = ({ exam, showAction = true }: { exam: typeof activeExams[0]; showAction?: boolean }) => (
    <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 hover:border-[#3a4a6a] transition-colors">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <Badge variant={
              exam.status === 'active' ? 'green' :
              exam.status === 'scheduled' ? 'blue' :
              exam.status === 'ended' ? 'amber' : 'red'
            }>
              {exam.status === 'active' ? 'Live Now' : exam.status}
            </Badge>
            <Badge variant="gray">{exam.examType}</Badge>
            {exam.proctoringLevel !== 'none' && (
              <Badge variant="purple">{exam.proctoringLevel} proctoring</Badge>
            )}
          </div>
          <h3 className="text-sm font-semibold text-[#e8eaf0] mb-1">{exam.title}</h3>
          <div className="flex gap-4 text-xs text-[#6b7494] flex-wrap">
            {exam.startTime && (
              <span>📅 {new Date(exam.startTime).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            )}
            <span>⏱ {exam.duration} min</span>
            <span>Pass: {exam.passMark}%</span>
          </div>
        </div>
        {showAction && exam.status === 'active' && (
          <Link href={`/exams/${exam.id}/lobby`}>
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors">
              Enter Exam →
            </button>
          </Link>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#0a0d14]">
      {/* Topbar */}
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
          <Link href="/student/results" className="text-[#9aa3c0] hover:text-[#e8eaf0] transition-colors">Results</Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-8 space-y-8">
        <h1 className="text-2xl font-bold text-[#e8eaf0]">My Exams</h1>

        {activeExams.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-[#e8eaf0] mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse-dot" />
              Active Now ({activeExams.length})
            </h2>
            <div className="space-y-3">
              {activeExams.map((e) => <ExamCard key={e.id} exam={e} />)}
            </div>
          </section>
        )}

        {scheduledExams.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-[#e8eaf0] mb-3">Upcoming ({scheduledExams.length})</h2>
            <div className="space-y-3">
              {scheduledExams.map((e) => <ExamCard key={e.id} exam={e} />)}
            </div>
          </section>
        )}

        {completedExams.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-[#e8eaf0] mb-3">Past Exams</h2>
            <div className="space-y-3">
              {completedExams.map((e) => (
                <div key={e.id} className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 opacity-80">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={e.status === 'ended' ? 'amber' : 'red'}>{e.status}</Badge>
                      </div>
                      <p className="text-sm font-medium text-[#e8eaf0]">{e.title}</p>
                      {e.endTime && (
                        <p className="text-xs text-[#6b7494] mt-1">
                          Ended {new Date(e.endTime).toLocaleDateString('en-NG')}
                        </p>
                      )}
                    </div>
                    <Link href="/student/results">
                      <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-xs rounded-lg hover:bg-[#252d4a] transition-colors">
                        View Result
                      </button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeExams.length === 0 && scheduledExams.length === 0 && completedExams.length === 0 && (
          <div className="text-center py-20 text-[#6b7494]">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="mx-auto mb-4 opacity-30">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            <p className="text-sm">No exams found. Contact your administrator to get enrolled.</p>
          </div>
        )}
      </main>
    </div>
  )
}
