'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Button, Badge } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface TheoryAnswer {
  id: string
  answer: string
  marksAwarded: number | null
  question: {
    id: string
    question: string
    marks: number
    correctAnswer: string | null
    explanation: string | null
  }
  user: { fullName: string; studentId: string | null }
  session: { startTime: string; endTime: string | null }
}

interface AIGradeSuggestion {
  suggestedMarks: number
  justification: string
  keyPointsHit: string[]
  keyPointsMissed: string[]
  maxMarks: number
}

export default function TheoryGradingPage() {
  const router = useRouter()
  const params = useParams()
  const resultId = params.id as string

  const [answers, setAnswers] = useState<TheoryAnswer[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [marks, setMarks] = useState<Record<string, number>>({})
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [aiSuggestion, setAiSuggestion] = useState<Record<string, AIGradeSuggestion>>({})
  const [aiLoading, setAiLoading] = useState<string | null>(null)

  useEffect(() => {
    fetchWithAuth(`/api/admin/results/${resultId}/theory-answers`)
      .then((r) => r.json())
      .then((d) => {
        setAnswers(d.answers ?? [])
        // Pre-fill any already-graded marks
        const m: Record<string, number> = {}
        d.answers?.forEach((a: TheoryAnswer) => {
          if (a.marksAwarded !== null) m[a.id] = a.marksAwarded
        })
        setMarks(m)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [resultId])

  const handleSave = async (answerId: string) => {
    setSaving(answerId)
    try {
      const res = await fetchWithAuth(`/api/admin/results/${resultId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answerId,
          marksAwarded: marks[answerId] ?? 0,
          feedback: feedback[answerId] ?? '',
        }),
      })
      if (res.ok) {
        setAnswers((prev) =>
          prev.map((a) =>
            a.id === answerId ? { ...a, marksAwarded: marks[answerId] ?? 0 } : a
          )
        )
      }
    } finally {
      setSaving(null)
    }
  }

  const handleAISuggest = async (answerId: string) => {
    setAiLoading(answerId)
    try {
      const res = await fetchWithAuth('/api/results/ai-grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answerId }),
      })
      if (res.ok) {
        const data = await res.json()
        setAiSuggestion((p) => ({ ...p, [answerId]: data }))
        // Pre-fill suggested marks (examiner can override)
        setMarks((p) => ({ ...p, [answerId]: data.suggestedMarks }))
      }
    } finally {
      setAiLoading(null)
    }
  }

  const ungradedCount = answers.filter((a) => a.marksAwarded === null).length

  if (loading) {
    return (
      <AdminShell title="Theory Grading">
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminShell>
    )
  }

  return (
    <AdminShell
      title="Theory Grading"
      actions={
        <div className="flex items-center gap-3">
          {ungradedCount > 0 && (
            <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full">
              {ungradedCount} ungraded
            </span>
          )}
          <Button variant="ghost" onClick={() => router.back()}>← Back</Button>
        </div>
      }
    >
      {answers.length === 0 ? (
        <div className="text-center py-20 text-[#6b7494]">
          <p className="text-sm">No theory answers found for this result.</p>
        </div>
      ) : (
        <div className="space-y-5 max-w-3xl">
          {answers.map((answer, i) => {
            const ai = aiSuggestion[answer.id]
            const isGraded = answer.marksAwarded !== null
            const currentMarks = marks[answer.id] ?? answer.marksAwarded ?? 0

            return (
              <Card key={answer.id}>
                <CardHeader
                  title={`Q${i + 1} — ${answer.question.marks} marks`}
                  subtitle={answer.user.fullName + (answer.user.studentId ? ` · ${answer.user.studentId}` : '')}
                >
                  {isGraded
                    ? <Badge variant="green">{answer.marksAwarded}/{answer.question.marks}</Badge>
                    : <Badge variant="amber">Ungraded</Badge>}
                </CardHeader>

                <div className="p-5 space-y-4">
                  {/* Question */}
                  <div className="p-3 bg-[#0f1320] rounded-lg border border-[#2a3350]">
                    <p className="text-xs font-semibold text-[#6b7494] mb-1 uppercase tracking-wider">Question</p>
                    <p className="text-sm text-[#e8eaf0] leading-relaxed">{answer.question.question}</p>
                  </div>

                  {/* Model answer */}
                  {answer.question.correctAnswer && (
                    <div className="p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-lg">
                      <p className="text-xs font-semibold text-emerald-400 mb-1 uppercase tracking-wider">Model Answer / Key Points</p>
                      <p className="text-xs text-[#9aa3c0] leading-relaxed whitespace-pre-wrap">{answer.question.correctAnswer}</p>
                    </div>
                  )}

                  {/* Student answer */}
                  <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded-lg">
                    <p className="text-xs font-semibold text-blue-400 mb-1 uppercase tracking-wider">Student Answer</p>
                    <p className="text-sm text-[#e8eaf0] leading-relaxed whitespace-pre-wrap">
                      {answer.answer ?? <span className="text-[#6b7494] italic">No answer provided</span>}
                    </p>
                  </div>

                  {/* AI suggestion */}
                  {ai && (
                    <div className="p-3 bg-violet-500/5 border border-violet-500/20 rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider">AI Suggestion</p>
                        <span className="text-xs font-bold text-violet-400">{ai.suggestedMarks}/{ai.maxMarks} marks suggested</span>
                      </div>
                      <p className="text-xs text-[#9aa3c0] mb-2">{ai.justification}</p>
                      {ai.keyPointsHit.length > 0 && (
                        <div className="mb-1">
                          <p className="text-[10px] text-emerald-400 mb-0.5">✓ Key points hit:</p>
                          {ai.keyPointsHit.map((p, j) => <p key={j} className="text-[10px] text-[#9aa3c0] ml-2">· {p}</p>)}
                        </div>
                      )}
                      {ai.keyPointsMissed.length > 0 && (
                        <div>
                          <p className="text-[10px] text-red-400 mb-0.5">✗ Key points missed:</p>
                          {ai.keyPointsMissed.map((p, j) => <p key={j} className="text-[10px] text-[#9aa3c0] ml-2">· {p}</p>)}
                        </div>
                      )}
                      <p className="text-[10px] text-violet-400/60 mt-2">AI suggestion — examiner must confirm.</p>
                    </div>
                  )}

                  {/* Grading controls */}
                  <div className="flex items-end gap-4 flex-wrap">
                    <div>
                      <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">
                        Marks Awarded (max {answer.question.marks})
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={currentMarks}
                          onChange={(e) => setMarks((p) => ({ ...p, [answer.id]: Math.max(0, Math.min(answer.question.marks, Number(e.target.value))) }))}
                          min={0}
                          max={answer.question.marks}
                          className="w-20 px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm text-center font-bold focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-xs text-[#6b7494]">/ {answer.question.marks}</span>
                      </div>
                    </div>

                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Feedback (optional)</label>
                      <input
                        type="text"
                        value={feedback[answer.id] ?? ''}
                        onChange={(e) => setFeedback((p) => ({ ...p, [answer.id]: e.target.value }))}
                        placeholder="Brief examiner comment..."
                        className="w-full px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Button onClick={() => handleSave(answer.id)} loading={saving === answer.id} size="sm">
                      {isGraded ? 'Update Grade' : 'Save Grade'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={aiLoading === answer.id}
                      onClick={() => handleAISuggest(answer.id)}
                    >
                      ✨ AI Suggest
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </AdminShell>
  )
}
