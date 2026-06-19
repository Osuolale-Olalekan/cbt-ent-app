import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Badge, Table, Th, Td, Tr } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const DIFFICULTY_COLOR = {
  easy:   'green',
  medium: 'amber',
  hard:   'red',
  expert: 'purple',
} as const

const TYPE_COLOR = {
  mcq:          'blue',
  multi_select: 'cyan',
  theory:       'purple',
  fill_blank:   'amber',
  true_false:   'green',
  matching:     'gray',
  image_based:  'blue',
  audio:        'gray',
} as const

export default async function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: { bankId?: string; examId?: string; type?: string; difficulty?: string; search?: string; page?: string }
}) {
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const { bankId, examId, type, difficulty, search, page: pageStr } = searchParams
  const page = parseInt(pageStr ?? '1', 10)
  const limit = 50

  const where: Record<string, unknown> = {}
  if (bankId)     where.bankId = bankId
  if (examId)     where.examId = examId
  if (type)       where.type = type
  if (difficulty) where.difficulty = difficulty
  if (search)     where.question = { contains: search, mode: 'insensitive' }

  const [questions, total, banks, typeCounts] = await prisma.$transaction([
    prisma.question.findMany({
      where,
      orderBy: [{ bankId: 'asc' }, { orderIndex: 'asc' }],
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.question.count({ where }),
    prisma.questionBank.findMany({
      where: { organizationId: user.orgId },
      include: { _count: { select: { questions: true } } },
      orderBy: { name: 'asc' },
    }),
    prisma.question.groupBy({
      by: ['type'],
      _count: true,
    }),
  ])

  const typeCountMap = typeCounts.reduce<Record<string, number>>((acc, t) => {
    acc[t.type] = t._count
    return acc
  }, {})

  return (
    <AdminShell
      title="Question Banks"
      actions={
        <div className="flex gap-2">
          <Link href="/admin/questions/import">
            <button className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm font-medium rounded-lg hover:bg-[#252d4a] transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              Import CSV
            </button>
          </Link>
          <Link href="/admin/questions/new">
            <button className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
              Add Question
            </button>
          </Link>
        </div>
      }
    >
      {/* Banks sidebar row */}
      {banks.length > 0 && (
        <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
          <Link href="/admin/questions">
            <div className={`flex-shrink-0 px-4 py-2.5 rounded-xl border cursor-pointer transition-all text-sm ${
              !bankId && !examId
                ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                : 'bg-[#141929] border-[#2a3350] text-[#9aa3c0] hover:border-[#3a4a6a]'
            }`}>
              <span className="font-semibold">All Questions</span>
              <span className="ml-2 text-xs opacity-70">{total}</span>
            </div>
          </Link>
          {banks.map((bank) => (
            <Link key={bank.id} href={`/admin/questions?bankId=${bank.id}`}>
              <div className={`flex-shrink-0 px-4 py-2.5 rounded-xl border cursor-pointer transition-all text-sm ${
                bankId === bank.id
                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                  : 'bg-[#141929] border-[#2a3350] text-[#9aa3c0] hover:border-[#3a4a6a]'
              }`}>
                <span className="font-semibold">{bank.name}</span>
                <span className="ml-2 text-xs opacity-70">{bank._count.questions}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Type distribution */}
      <div className="grid grid-cols-4 md:grid-cols-8 gap-2 mb-5">
        {Object.entries(typeCountMap).map(([t, count]) => (
          <Link key={t} href={`/admin/questions?type=${t}${bankId ? `&bankId=${bankId}` : ''}`}>
            <div className={`p-3 rounded-xl border cursor-pointer transition-all text-center ${
              type === t
                ? 'bg-blue-500/10 border-blue-500/30'
                : 'bg-[#141929] border-[#2a3350] hover:border-[#3a4a6a]'
            }`}>
              <p className="text-base font-bold text-[#e8eaf0]">{count}</p>
              <p className="text-[10px] text-[#6b7494] mt-0.5 capitalize">{t.replace('_', ' ')}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Search + filters */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <form method="GET" className="flex gap-3 flex-wrap flex-1">
          {bankId && <input type="hidden" name="bankId" value={bankId} />}
          <input
            name="search"
            defaultValue={search}
            placeholder="Search questions..."
            className="flex-1 min-w-[200px] px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500"
          />
          <select
            name="type"
            defaultValue={type ?? ''}
            className="px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">All Types</option>
            {['mcq','multi_select','theory','fill_blank','true_false','matching','image_based','audio'].map((t) => (
              <option key={t} value={t}>{t.replace('_', ' ')}</option>
            ))}
          </select>
          <select
            name="difficulty"
            defaultValue={difficulty ?? ''}
            className="px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">All Difficulties</option>
            {['easy','medium','hard','expert'].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <button type="submit" className="px-3 py-2 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
            Search
          </button>
        </form>
      </div>

      <Card>
        <CardHeader title={`Questions (${total})`} />
        <Table>
          <thead>
            <tr>
              <Th>#</Th>
              <Th>Question</Th>
              <Th>Type</Th>
              <Th>Difficulty</Th>
              <Th>Marks</Th>
              <Th>Tags</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {questions.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-12 text-sm text-[#6b7494]">
                  No questions found.{' '}
                  <Link href="/admin/questions/new" className="text-blue-400">Add one →</Link>
                </td>
              </tr>
            ) : (
              questions.map((q, i) => (
                <Tr key={q.id}>
                  <Td>
                    <span className="font-mono text-[10px] text-[#6b7494]">
                      {String((page - 1) * limit + i + 1).padStart(3, '0')}
                    </span>
                  </Td>
                  <Td>
                    <p className="text-xs text-[#e8eaf0] font-medium max-w-[320px] truncate">{q.question}</p>
                  </Td>
                  <Td>
                    <Badge variant={(TYPE_COLOR[q.type as keyof typeof TYPE_COLOR] ?? 'gray') as any}>
                      {q.type.replace('_', ' ')}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge variant={(DIFFICULTY_COLOR[q.difficulty as keyof typeof DIFFICULTY_COLOR] ?? 'gray') as any}>
                      {q.difficulty}
                    </Badge>
                  </Td>
                  <Td>
                    <span className="text-xs font-bold text-[#e8eaf0]">{q.marks}</span>
                  </Td>
                  <Td>
                    <div className="flex gap-1 flex-wrap max-w-[150px]">
                      {(q.tags ?? []).slice(0, 2).map((tag) => (
                        <span key={tag} className="px-1.5 py-0.5 bg-[#1e2640] border border-[#2a3350] rounded text-[10px] text-[#6b7494]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </Td>
                  <Td>
                    <div className="flex gap-1.5">
                      <Link href={`/admin/questions/${q.id}`}>
                        <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">
                          Edit
                        </button>
                      </Link>
                      <button className="px-2 py-1 text-[10px] bg-red-500/10 border border-red-500/20 text-red-400 rounded hover:bg-red-500/20 transition-colors">
                        Delete
                      </button>
                    </div>
                  </Td>
                </Tr>
              ))
            )}
          </tbody>
        </Table>
      </Card>

      {/* CSV Import info */}
      <div className="mt-4 p-4 bg-[#141929] border border-[#2a3350] rounded-xl">
        <p className="text-xs font-semibold text-[#9aa3c0] mb-1.5">CSV Import Format</p>
        <p className="text-[10px] text-[#6b7494] font-mono">
          question, type, option_a, option_b, option_c, option_d, correct_answer, marks, difficulty, explanation, tags
        </p>
        <p className="text-[10px] text-[#6b7494] mt-1">
          Types: mcq | multi_select | theory | fill_blank | true_false · Difficulties: easy | medium | hard | expert · Tags: semicolon-separated
        </p>
      </div>
    </AdminShell>
  )
}
