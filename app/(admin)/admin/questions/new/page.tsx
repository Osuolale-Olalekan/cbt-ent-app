'use client'

import { useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Input, Button, Select, Textarea } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

const TYPE_OPTIONS = [
  { value: 'mcq',          label: 'Multiple Choice (MCQ)' },
  { value: 'multi_select', label: 'Multi-Select (partial marking)' },
  { value: 'true_false',   label: 'True / False' },
  { value: 'fill_blank',   label: 'Fill in the Blank' },
  { value: 'theory',       label: 'Theory / Essay (manual grading)' },
  { value: 'matching',     label: 'Matching Pairs' },
  { value: 'image_based',  label: 'Image-Based MCQ' },
]

const DIFFICULTY_OPTIONS = [
  { value: 'easy',   label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard',   label: 'Hard' },
  { value: 'expert', label: 'Expert' },
]

interface Option { id: string; text: string }

function NewQuestionContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const examId = searchParams.get('examId') ?? ''
  const bankId = searchParams.get('bankId') ?? ''

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    type:          'mcq',
    question:      '',
    correctAnswer: '',
    explanation:   '',
    marks:         2,
    difficulty:    'medium',
    tags:          '',
  })

  const [options, setOptions] = useState<Option[]>([
    { id: 'a', text: '' },
    { id: 'b', text: '' },
    { id: 'c', text: '' },
    { id: 'd', text: '' },
  ])

  const set = (k: keyof typeof form, v: unknown) => setForm((p) => ({ ...p, [k]: v }))
  const setOpt = (id: string, text: string) =>
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, text } : o)))

  const showOptions = ['mcq', 'multi_select', 'true_false', 'image_based'].includes(form.type)
  const trueFalseMode = form.type === 'true_false'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.question.trim()) { setError('Question text is required'); return }
    setError('')
    setLoading(true)

    try {
      const payload: Record<string, unknown> = {
        type:          form.type,
        question:      form.question,
        correctAnswer: form.correctAnswer || null,
        explanation:   form.explanation   || null,
        marks:         Number(form.marks),
        difficulty:    form.difficulty,
        tags:          form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        examId:        examId || null,
        bankId:        bankId || null,
      }

      if (showOptions && !trueFalseMode) {
        payload.options = options.filter((o) => o.text.trim())
      }

      if (trueFalseMode) {
        payload.options = [
          { id: 'true',  text: 'True'  },
          { id: 'false', text: 'False' },
        ]
      }

      const res = await fetchWithAuth('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Failed to create question'); return }

      if (examId) router.push(`/admin/exams/${examId}`)
      else router.push('/admin/questions')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AdminShell title="Add Question">
      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5">
        <Card>
          <CardHeader title="Question Details" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Select
                label="Question Type"
                options={TYPE_OPTIONS}
                value={form.type}
                onChange={(e) => set('type', e.target.value)}
              />
              <Select
                label="Difficulty"
                options={DIFFICULTY_OPTIONS}
                value={form.difficulty}
                onChange={(e) => set('difficulty', e.target.value)}
              />
              <Input
                label="Marks"
                type="number"
                value={form.marks}
                onChange={(e) => set('marks', e.target.value)}
                min={0}
              />
            </div>

            <Textarea
              label="Question Text * (supports Markdown / LaTeX)"
              value={form.question}
              onChange={(e) => set('question', e.target.value)}
              placeholder="Enter your question here. Use $...$ for inline LaTeX."
              rows={4}
              required
            />

            <Input
              label="Tags (comma-separated)"
              value={form.tags}
              onChange={(e) => set('tags', e.target.value)}
              placeholder="e.g. data-structures, algorithms, week-3"
            />
          </div>
        </Card>

        {/* Options for MCQ types */}
        {showOptions && !trueFalseMode && (
          <Card>
            <CardHeader title="Answer Options" />
            <div className="p-5 space-y-3">
              {options.map((opt) => (
                <div key={opt.id} className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#1e2640] border border-[#2a3350] flex items-center justify-center text-xs font-bold text-[#9aa3c0] flex-shrink-0 uppercase">
                    {opt.id}
                  </span>
                  <input
                    value={opt.text}
                    onChange={(e) => setOpt(opt.id, e.target.value)}
                    placeholder={`Option ${opt.id.toUpperCase()}`}
                    className="flex-1 px-3 py-2 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-[#9aa3c0] flex-shrink-0">
                    <input
                      type={form.type === 'multi_select' ? 'checkbox' : 'radio'}
                      name="correct"
                      value={opt.id}
                      checked={form.correctAnswer === opt.id}
                      onChange={() => set('correctAnswer', opt.id)}
                      className="accent-blue-600"
                    />
                    Correct
                  </label>
                </div>
              ))}

              {options.length < 6 && (
                <button
                  type="button"
                  onClick={() => {
                    const ids = ['a','b','c','d','e','f']
                    setOptions((p) => [...p, { id: ids[p.length], text: '' }])
                  }}
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  + Add option
                </button>
              )}
            </div>
          </Card>
        )}

        {/* Fill blank / theory answer key */}
        {(form.type === 'fill_blank' || form.type === 'theory') && (
          <Card>
            <CardHeader title={form.type === 'fill_blank' ? 'Correct Answer / Regex' : 'Model Answer (for AI grading)'} />
            <div className="p-5">
              <Textarea
                value={form.correctAnswer}
                onChange={(e) => set('correctAnswer', e.target.value)}
                placeholder={
                  form.type === 'fill_blank'
                    ? 'Exact text or regex pattern, e.g. binary tree'
                    : 'Model answer or key marking points (used for AI-assisted grading)'
                }
                rows={form.type === 'theory' ? 6 : 2}
              />
            </div>
          </Card>
        )}

        {/* Explanation */}
        <Card>
          <CardHeader title="Explanation (shown after exam)" />
          <div className="p-5">
            <Textarea
              value={form.explanation}
              onChange={(e) => set('explanation', e.target.value)}
              placeholder="Optional explanation shown to students after results are released..."
              rows={3}
            />
          </div>
        </Card>

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <Button type="submit" loading={loading}>Save Question</Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </AdminShell>
  )
}

export default function NewQuestionPage() {
  return (
    <Suspense fallback={
      <AdminShell title="Add Question">
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminShell>
    }>
      <NewQuestionContent />
    </Suspense>
  )
}
