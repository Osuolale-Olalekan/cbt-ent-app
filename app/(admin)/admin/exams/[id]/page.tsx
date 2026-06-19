import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Badge, Button, Table, Th, Td, Tr, StatCard } from '@/components/ui'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function ExamDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const exam = await prisma.exam.findUnique({
    where: { id, organizationId: user.orgId },
    include: {
      creator:      { select: { fullName: true } },
      gradingScheme:{ select: { name: true } },
      questions:    { orderBy: { orderIndex: 'asc' } },
      _count:       { select: { enrollments: true, sessions: true } },
    },
  })

  if (!exam) notFound()

  const settings = exam.settings as Record<string, unknown>

  const completedSessions = await prisma.examSession.count({
    where: { examId: exam.id, isSubmitted: true },
  })

  const resultStats = await prisma.result.aggregate({
    where: { examId: exam.id, isVoided: false },
    _avg: { percentage: true },
    _count: true,
  })

  const statusColor = (s: string) => {
    switch (s) {
      case 'active': return 'green'; case 'scheduled': return 'blue'
      case 'ended': return 'amber'; case 'cancelled': return 'red'
      default: return 'gray'
    }
  }

  const questionTypeColor: Record<string, string> = {
    mcq: 'badge-blue', theory: 'badge-purple', fill_blank: 'badge-amber',
    true_false: 'badge-green', multi_select: 'badge-cyan', matching: 'badge-gray',
  }

  return (
    <AdminShell
      title={exam.title}
      actions={
        <div className="flex gap-2 flex-wrap">
          {exam.status === 'draft' && (
            <form action={`/api/exams/${exam.id}/publish`} method="POST">
              <button
                type="submit"
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Publish Exam
              </button>
            </form>
          )}
          {exam.status === 'active' && (
            <Link href={`/admin/live?examId=${exam.id}`}>
              <button className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-medium rounded-lg hover:bg-emerald-500/20 transition-colors">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-dot" />
                Live Monitor
              </button>
            </Link>
          )}
          <Link href={`/admin/results?examId=${exam.id}`}>
            <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
              Results
            </button>
          </Link>
          <Link href={`/api/results/export/${exam.id}?format=excel`}>
            <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
              Export Excel
            </button>
          </Link>
        </div>
      }
    >
      {/* Header card */}
      <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 mb-5">
        <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Badge variant={statusColor(exam.status) as any}>{exam.status}</Badge>
              <Badge variant="gray">{exam.examType}</Badge>
              <Badge variant="purple">{exam.proctoringLevel} proctoring</Badge>
            </div>
            <h2 className="text-lg font-bold text-[#e8eaf0] mb-1">{exam.title}</h2>
            {exam.description && <p className="text-sm text-[#9aa3c0]">{exam.description}</p>}
          </div>
          {exam.status !== 'cancelled' && exam.status !== 'ended' && (
            <Link href={`/admin/exams/${exam.id}/edit`}>
              <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
                Edit Exam
              </button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Duration',   value: `${exam.duration} min` },
            { label: 'Total Marks',value: exam.totalMarks },
            { label: 'Pass Mark',  value: `${exam.passMark}%` },
            { label: 'Created by', value: exam.creator.fullName },
          ].map((s) => (
            <div key={s.label} className="bg-[#0f1320] rounded-lg p-3">
              <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-0.5">{s.label}</p>
              <p className="text-sm font-semibold text-[#e8eaf0]">{s.value}</p>
            </div>
          ))}
        </div>

        {exam.startTime && (
          <div className="mt-3 pt-3 border-t border-[#2a3350] flex gap-6 text-xs text-[#6b7494] flex-wrap">
            <span>📅 Start: {new Date(exam.startTime).toLocaleString('en-NG')}</span>
            {exam.endTime && <span>🏁 End: {new Date(exam.endTime).toLocaleString('en-NG')}</span>}
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
        <StatCard label="Questions"   value={exam.questions.length}     color="blue"   />
        <StatCard label="Enrolled"    value={exam._count.enrollments}   color="green"  />
        <StatCard label="Submissions" value={completedSessions}         color="purple" />
        <StatCard label="Avg Score"   value={`${Math.round(resultStats._avg.percentage ?? 0)}%`} color="amber" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mb-5">
        {/* Settings summary */}
        <Card>
          <CardHeader title="Exam Settings" />
          <div className="p-5 space-y-2.5">
            {[
              { label: 'Randomize Questions', value: settings.randomizeQuestions ? 'Yes' : 'No' },
              { label: 'Randomize Options',   value: settings.randomizeOptions ? 'Yes' : 'No' },
              { label: 'Max Attempts',        value: settings.maxAttempts ?? 1 },
              { label: 'Allow Review',        value: settings.allowReview ? 'Yes' : 'No' },
              { label: 'Result Release',      value: String(settings.resultReleaseMode ?? 'immediate') },
              { label: 'Max Extension',       value: `${settings.maxExtensionMinutes ?? 60} min` },
              { label: 'Grading Scheme',      value: exam.gradingScheme?.name ?? 'Default' },
            ].map((s) => (
              <div key={s.label} className="flex justify-between items-center py-1.5 border-b border-[#2a3350] last:border-0">
                <span className="text-xs text-[#9aa3c0]">{s.label}</span>
                <span className="text-xs font-semibold text-[#e8eaf0] capitalize">{String(s.value)}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Reschedule history */}
        <Card>
          <CardHeader title="Schedule History" />
          <div className="p-5">
            {(exam.rescheduleHistory as unknown[]).length === 0 ? (
              <p className="text-sm text-[#6b7494] text-center py-4">No reschedules recorded</p>
            ) : (
              <div className="space-y-3">
                {(exam.rescheduleHistory as Array<Record<string, string>>).map((h, i) => (
                  <div key={i} className="p-3 bg-[#0f1320] rounded-lg border border-[#2a3350] text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-amber-400">Rescheduled</span>
                      <span className="text-[#6b7494]">{new Date(h.changedAt).toLocaleDateString('en-NG')}</span>
                    </div>
                    <p className="text-[#9aa3c0]">Reason: {h.reason}</p>
                    <p className="text-[#6b7494] mt-1">
                      {h.previousStart ? new Date(h.previousStart).toLocaleDateString('en-NG') : 'Unset'}
                      {' → '}
                      {new Date(h.newStart).toLocaleDateString('en-NG')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Questions table */}
      <Card>
        <CardHeader title={`Questions (${exam.questions.length})`}>
          <Link href={`/admin/questions/new?examId=${exam.id}`}>
            <button className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Question
            </button>
          </Link>
        </CardHeader>
        {exam.questions.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#6b7494]">
            No questions yet.{' '}
            <Link href={`/admin/questions/new?examId=${exam.id}`} className="text-blue-400">Add questions →</Link>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>#</Th><Th>Question</Th><Th>Type</Th><Th>Difficulty</Th><Th>Marks</Th><Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {exam.questions.map((q, i) => (
                <Tr key={q.id}>
                  <Td><span className="font-mono text-[10px] text-[#6b7494]">{String(i + 1).padStart(2, '0')}</span></Td>
                  <Td><p className="text-xs text-[#e8eaf0] max-w-xs truncate">{q.question}</p></Td>
                  <Td>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      q.type === 'mcq' ? 'bg-blue-500/10 text-blue-400' :
                      q.type === 'theory' ? 'bg-violet-500/10 text-violet-400' :
                      'bg-[#1e2640] text-[#6b7494]'
                    }`}>
                      {q.type.replace('_', ' ')}
                    </span>
                  </Td>
                  <Td>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      q.difficulty === 'easy' ? 'bg-emerald-500/10 text-emerald-400' :
                      q.difficulty === 'hard' || q.difficulty === 'expert' ? 'bg-red-500/10 text-red-400' :
                      'bg-amber-500/10 text-amber-400'
                    }`}>
                      {q.difficulty}
                    </span>
                  </Td>
                  <Td><span className="text-xs font-bold text-[#e8eaf0]">{q.marks}</span></Td>
                  <Td>
                    <div className="flex gap-1.5">
                      <Link href={`/admin/questions/${q.id}`}>
                        <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">Edit</button>
                      </Link>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </AdminShell>
  )
}
