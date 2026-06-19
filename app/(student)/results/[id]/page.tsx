import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { Badge } from '@/components/ui'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function ResultDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireRole(['student', 'admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const result = await prisma.result.findUnique({
    where: { id },
    include: {
      exam: {
        select: {
          id: true, title: true, totalMarks: true, passMark: true,
          examType: true, settings: true,
        },
      },
      session: {
        select: {
          startTime: true, endTime: true,
          tabSwitchCount: true, violations: true, submitTrigger: true,
        },
      },
      user: { select: { fullName: true, email: true, studentId: true } },
      certificate: { select: { verifyToken: true, issuedAt: true } },
    },
  })

  if (!result) notFound()

  // Students can only see their own results
  if (user.role === 'student' && result.userId !== user.sub) notFound()

  // Check if result is released for students
  if (user.role === 'student' && (!result.resultReleasedAt || result.resultReleasedAt > new Date())) {
    return (
      <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg font-semibold text-[#e8eaf0] mb-2">Results Pending</p>
          <p className="text-sm text-[#6b7494]">Your results will be released by your institution. Please check back later.</p>
          <Link href="/dashboard">
            <button className="mt-4 px-4 py-2 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
              Back to Dashboard
            </button>
          </Link>
        </div>
      </div>
    )
  }

  const passed = result.percentage >= result.exam.passMark
  const settings = result.exam.settings as Record<string, unknown>
  const allowReview = settings.allowReview as boolean ?? true

  // Fetch answers for review (if allowed)
  let answers = null
  if (allowReview || user.role !== 'student') {
    answers = await prisma.answer.findMany({
      where: { sessionId: result.sessionId },
      include: {
        question: {
          select: {
            id: true, question: true, type: true, options: true,
            correctAnswer: true, explanation: true, marks: true,
          },
        },
      },
      orderBy: { question: { orderIndex: 'asc' } },
    })
  }

  const timeTaken = result.session.startTime && result.session.endTime
    ? Math.round((result.session.endTime.getTime() - result.session.startTime.getTime()) / 60000)
    : null

  const violations = result.session.violations as Array<{ type: string; severity: string; timestamp: string }>

  return (
    <div className="min-h-screen bg-[#0a0d14] pb-16">
      {/* Back nav */}
      <div className="bg-[#0f1320] border-b border-[#2a3350] px-5 py-3 flex items-center gap-3">
        <Link href={user.role === 'student' ? '/student/results' : '/admin/results'}>
          <button className="text-sm text-[#9aa3c0] hover:text-[#e8eaf0] transition-colors flex items-center gap-1.5">
            ← Back
          </button>
        </Link>
        <span className="text-[#6b7494]">/</span>
        <span className="text-sm text-[#6b7494] truncate">{result.exam.title}</span>
        <div className="ml-auto flex gap-2">
          <a href={`/api/results/${result.id}/download?format=pdf`} target="_blank">
            <button className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-xs rounded-lg hover:bg-[#252d4a] transition-colors">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              Download PDF
            </button>
          </a>
          {result.exam.examType === 'certification' && passed && (
            <a href={`/api/results/${result.id}/download?format=certificate`} target="_blank">
              <button className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-lg hover:bg-emerald-500/20 transition-colors">
                🏆 Certificate
              </button>
            </a>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-5 py-8">
        {/* Score hero */}
        <div className={`rounded-2xl p-8 text-center mb-6 border ${
          passed
            ? 'bg-emerald-500/5 border-emerald-500/20'
            : 'bg-red-500/5 border-red-500/20'
        }`}>
          <p className={`text-7xl font-black tracking-tighter mb-2 ${passed ? 'text-emerald-400' : 'text-red-400'}`}>
            {Math.round(result.percentage)}%
          </p>
          <p className="text-2xl font-bold text-[#e8eaf0] mb-1">
            {result.grade ? `Grade ${result.grade}` : (passed ? 'Passed' : 'Failed')}
          </p>
          <p className="text-sm text-[#9aa3c0] mb-4">
            {result.score} / {result.exam.totalMarks} marks
            {result.rank && ` · Ranked #${result.rank}`}
          </p>
          <Badge variant={passed ? 'green' : 'red'} className="text-sm px-4 py-1">
            {passed ? '✓ PASSED' : '✗ FAILED'}
          </Badge>
        </div>

        {/* Meta stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Score',        value: `${result.score}/${result.exam.totalMarks}` },
            { label: 'Time Taken',   value: timeTaken ? `${timeTaken} min` : '—' },
            { label: 'Rank',         value: result.rank ? `#${result.rank}` : '—' },
            { label: 'Violations',   value: violations.length },
          ].map((s) => (
            <div key={s.label} className="bg-[#141929] border border-[#2a3350] rounded-xl p-3 text-center">
              <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-1">{s.label}</p>
              <p className="text-base font-bold text-[#e8eaf0]">{s.value}</p>
            </div>
          ))}
        </div>

        {/* Violations summary */}
        {violations.length > 0 && (
          <div className="mb-6 p-4 bg-amber-500/5 border border-amber-500/20 rounded-xl">
            <p className="text-xs font-semibold text-amber-400 mb-2">⚠ {violations.length} Violation{violations.length > 1 ? 's' : ''} Recorded</p>
            <div className="space-y-1.5">
              {violations.slice(0, 5).map((v, i) => (
                <div key={i} className="flex items-center gap-2 text-xs text-[#9aa3c0]">
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${v.severity === 'critical' ? 'bg-red-400' : 'bg-amber-400'}`} />
                  <span className="capitalize">{v.type.replace(/_/g, ' ')}</span>
                  <span className="text-[#6b7494]">· {new Date(v.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Certificate for certification exams */}
        {result.exam.examType === 'certification' && passed && result.certificate && (
          <div className="mb-6 p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-xl flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-sm font-semibold text-emerald-400">🏆 Certificate Issued</p>
              <p className="text-xs text-[#9aa3c0] mt-0.5">
                Issued {new Date(result.certificate.issuedAt).toLocaleDateString('en-NG')} ·{' '}
                <a
                  href={`/verify/${result.certificate.verifyToken}`}
                  className="text-blue-400 hover:underline"
                  target="_blank"
                >
                  Verify certificate
                </a>
              </p>
            </div>
            <a href={`/api/results/${result.id}/download?format=certificate`} target="_blank">
              <button className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg transition-colors">
                Download Certificate
              </button>
            </a>
          </div>
        )}

        {/* Answer review */}
        {answers && (
          <div>
            <h2 className="text-base font-bold text-[#e8eaf0] mb-4">Answer Review</h2>
            <div className="space-y-3">
              {answers.map((answer, i) => {
                const q = answer.question
                const isCorrect = answer.isCorrect
                const isTheory = q.type === 'theory' || q.type === 'audio'

                return (
                  <div
                    key={answer.id}
                    className={`rounded-xl border p-4 ${
                      isTheory
                        ? 'border-[#2a3350] bg-[#141929]'
                        : isCorrect
                        ? 'border-emerald-500/20 bg-emerald-500/5'
                        : 'border-red-500/20 bg-red-500/5'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Tick/cross */}
                      {!isTheory && (
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                          isCorrect ? 'bg-emerald-500/20' : 'bg-red-500/20'
                        }`}>
                          {isCorrect ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22d3a0" strokeWidth="2.5">
                              <polyline points="20 6 9 17 4 12"/>
                            </svg>
                          ) : (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                              <path d="M18 6 6 18M6 6l12 12"/>
                            </svg>
                          )}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-[#6b7494] mb-1">Q{i + 1} · {q.marks} mark{q.marks !== 1 ? 's' : ''}</p>
                        <p className="text-sm text-[#e8eaf0] mb-2">{q.question}</p>

                        {/* Student's answer */}
                        {answer.answer && (
                          <div className="mb-1">
                            <span className="text-[10px] text-[#6b7494] uppercase tracking-wider">Your answer: </span>
                            <span className={`text-xs font-medium ${isCorrect ? 'text-emerald-400' : isTheory ? 'text-[#9aa3c0]' : 'text-red-400'}`}>
                              {answer.answer}
                            </span>
                          </div>
                        )}

                        {/* Correct answer (if wrong) */}
                        {!isCorrect && !isTheory && q.correctAnswer && (
                          <div className="mb-1">
                            <span className="text-[10px] text-[#6b7494] uppercase tracking-wider">Correct: </span>
                            <span className="text-xs font-medium text-emerald-400">{q.correctAnswer}</span>
                          </div>
                        )}

                        {/* Theory marks awarded */}
                        {isTheory && answer.marksAwarded != null && (
                          <div>
                            <span className="text-[10px] text-[#6b7494] uppercase tracking-wider">Marks awarded: </span>
                            <span className="text-xs font-bold text-blue-400">{answer.marksAwarded}/{q.marks}</span>
                          </div>
                        )}

                        {/* Explanation */}
                        {q.explanation && !isTheory && (
                          <div className="mt-2 p-2.5 bg-[#0f1320] rounded-lg">
                            <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-0.5">Explanation</p>
                            <p className="text-xs text-[#9aa3c0]">{q.explanation}</p>
                          </div>
                        )}
                      </div>

                      {/* Marks badge */}
                      <span className={`text-xs font-bold flex-shrink-0 ${
                        isTheory ? 'text-blue-400' : isCorrect ? 'text-emerald-400' : 'text-red-400'
                      }`}>
                        {isTheory ? `${answer.marksAwarded ?? '?'}/${q.marks}` : isCorrect ? `+${q.marks}` : '+0'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {!allowReview && user.role === 'student' && (
          <div className="p-4 bg-[#141929] border border-[#2a3350] rounded-xl text-center text-sm text-[#6b7494]">
            Answer review is not enabled for this exam.
          </div>
        )}
      </div>
    </div>
  )
}
