import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { Card, CardHeader, Badge, StatCard } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function StudentDashboardPage() {
  const user = await requireRole(['student']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [upcomingExams, recentResults, studentInfo] = await prisma.$transaction([
    // Exams the student is enrolled in that are scheduled or active
    prisma.exam.findMany({
      where: {
        organizationId: user.orgId,
        status: { in: ['active', 'scheduled'] },
        enrollments: { some: { userId: user.sub } },
      },
      orderBy: { startTime: 'asc' },
      take: 5,
    }),
    // Released results for this student
    prisma.result.findMany({
      where: {
        userId: user.sub,
        isVoided: false,
        resultReleasedAt: { lte: new Date() },
      },
      include: {
        exam: { select: { id: true, title: true, passMark: true, totalMarks: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.user.findUnique({
      where: { id: user.sub },
      select: { fullName: true, studentId: true, email: true },
    }),
  ])

  const totalExamsTaken = await prisma.result.count({
    where: { userId: user.sub, isVoided: false },
  })

  const avgScore = recentResults.length > 0
    ? Math.round(recentResults.reduce((s, r) => s + r.percentage, 0) / recentResults.length)
    : 0

  const pendingExams = upcomingExams.filter((e) => e.status === 'scheduled').length
  const activeExam   = upcomingExams.find((e) => e.status === 'active')

  return (
    <div className="min-h-screen bg-[#0a0d14]">
      {/* Simple topbar for students */}
      <header className="bg-[#0f1320] border-b border-[#2a3350] px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <span className="text-sm font-bold text-[#e8eaf0]">ExamCore</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/student/results">
            <button className="text-xs text-[#9aa3c0] hover:text-[#e8eaf0] transition-colors">My Results</button>
          </Link>
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-[10px] font-bold">
            {studentInfo?.fullName.split(' ').map((n) => n[0]).join('').slice(0, 2) ?? 'ST'}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 py-8">
        {/* Greeting */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#e8eaf0] mb-1">
            Good day, {studentInfo?.fullName.split(' ')[0]} 👋
          </h1>
          <p className="text-sm text-[#9aa3c0]">
            {studentInfo?.studentId && `${studentInfo.studentId} · `}
            {upcomingExams.length > 0
              ? `You have ${upcomingExams.length} exam${upcomingExams.length > 1 ? 's' : ''} scheduled`
              : 'No upcoming exams'}
          </p>
        </div>

        {/* Active exam banner */}
        {activeExam && (
          <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse-dot flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-emerald-400">Exam in Progress</p>
                <p className="text-xs text-[#9aa3c0]">{activeExam.title} · {activeExam.duration} minutes</p>
              </div>
            </div>
            <Link href={`/exams/${activeExam.id}/lobby`}>
              <button className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors">
                Enter Exam →
              </button>
            </Link>
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard label="Exams Taken" value={totalExamsTaken}  color="blue"   />
          <StatCard label="Average Score" value={`${avgScore}%`} color="green"  />
          <StatCard label="Upcoming" value={pendingExams}        color="amber"  />
          <StatCard
            label="Best Grade"
            value={recentResults.length > 0
              ? (recentResults.sort((a, b) => b.percentage - a.percentage)[0].grade ?? '—')
              : '—'}
            color="purple"
          />
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {/* Upcoming exams */}
          <Card>
            <CardHeader title="Upcoming Exams">
              <Link href="/student/exams" className="text-xs text-blue-400">View all →</Link>
            </CardHeader>
            <div>
              {upcomingExams.length === 0 ? (
                <div className="text-center py-10 text-sm text-[#6b7494]">No upcoming exams</div>
              ) : (
                upcomingExams.map((exam) => (
                  <div key={exam.id} className="px-5 py-4 border-b border-[#2a3350] last:border-0 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Badge variant={exam.status === 'active' ? 'green' : 'blue'}>
                          {exam.status === 'active' ? 'Live Now' : 'Upcoming'}
                        </Badge>
                      </div>
                      <p className="text-sm font-medium text-[#e8eaf0] truncate">{exam.title}</p>
                      <p className="text-xs text-[#6b7494] mt-0.5">
                        {exam.startTime
                          ? new Date(exam.startTime).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                          : 'Date TBD'} · {exam.duration}min
                      </p>
                    </div>
                    {exam.status === 'active' && (
                      <Link href={`/exams/${exam.id}/lobby`}>
                        <button className="flex-shrink-0 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors">
                          Start →
                        </button>
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Recent results */}
          <Card>
            <CardHeader title="Recent Results">
              <Link href="/student/results" className="text-xs text-blue-400">View all →</Link>
            </CardHeader>
            <div>
              {recentResults.length === 0 ? (
                <div className="text-center py-10 text-sm text-[#6b7494]">No results yet</div>
              ) : (
                recentResults.map((result) => (
                  <Link key={result.id} href={`/results/${result.id}`}>
                    <div className="px-5 py-4 border-b border-[#2a3350] last:border-0 flex items-center gap-3 hover:bg-[#0f1320] transition-colors cursor-pointer">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                        result.percentage >= (result.exam.passMark ?? 50)
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}>
                        {result.grade ?? Math.round(result.percentage)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#e8eaf0] truncate">{result.exam.title}</p>
                        <p className="text-xs text-[#6b7494]">
                          {result.score}/{result.exam.totalMarks} marks · {Math.round(result.percentage)}%
                          {result.rank && ` · Rank #${result.rank}`}
                        </p>
                      </div>
                      <Badge variant={result.percentage >= (result.exam.passMark ?? 50) ? 'green' : 'red'}>
                        {result.percentage >= (result.exam.passMark ?? 50) ? 'Pass' : 'Fail'}
                      </Badge>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </Card>
        </div>
      </main>
    </div>
  )
}
