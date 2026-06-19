'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Input, Button, Toggle, Select } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

const PROCTORING_OPTIONS = [
  { value: 'none',  label: 'None — no monitoring' },
  { value: 'basic', label: 'Basic — tab detection & fullscreen' },
  { value: 'ai',    label: 'AI — face-api.js client detection' },
  { value: 'full',  label: 'Full — AI + live human invigilator' },
]

const EXAM_TYPE_OPTIONS = [
  { value: 'standard',      label: 'Standard — fixed questions' },
  { value: 'adaptive',      label: 'Adaptive (CAT) — IRT-based' },
  { value: 'practice',      label: 'Practice — no timer, instant feedback' },
  { value: 'certification', label: 'Certification — generates certificate on pass' },
]

const RELEASE_MODE_OPTIONS = [
  { value: 'immediate',  label: 'Immediate — released as soon as grading completes' },
  { value: 'manual',     label: 'Manual — admin triggers release' },
  { value: 'scheduled',  label: 'Scheduled — released at a set date/time' },
]

export default function NewExamPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    title:            '',
    description:      '',
    examType:         'standard',
    duration:         60,
    startTime:        '',
    endTime:          '',
    passMark:         50,
    totalMarks:       100,
    proctoringLevel:  'none',
    // Settings
    randomizeQuestions:  true,
    randomizeOptions:    true,
    maxAttempts:         1,
    allowReview:         true,
    retakeCooldownMinutes: 0,
    resultReleaseMode:   'immediate',
    maxExtensionMinutes: 60,
  })

  const set = (k: keyof typeof form, v: unknown) => setForm((p) => ({ ...p, [k]: v }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim()) { setError('Exam title is required'); return }
    if (form.duration < 1)  { setError('Duration must be at least 1 minute'); return }
    setError('')
    setLoading(true)

    try {
      const res = await fetchWithAuth('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title:           form.title,
          description:     form.description || undefined,
          examType:        form.examType,
          duration:        Number(form.duration),
          startTime:       form.startTime || undefined,
          endTime:         form.endTime || undefined,
          passMark:        Number(form.passMark),
          totalMarks:      Number(form.totalMarks),
          proctoringLevel: form.proctoringLevel,
          settings: {
            randomizeQuestions:    form.randomizeQuestions,
            randomizeOptions:      form.randomizeOptions,
            maxAttempts:           Number(form.maxAttempts),
            allowReview:           form.allowReview,
            retakeCooldownMinutes: Number(form.retakeCooldownMinutes),
            resultReleaseMode:     form.resultReleaseMode,
            maxExtensionMinutes:   Number(form.maxExtensionMinutes),
          },
        }),
      })

      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Failed to create exam'); return }
      router.push(`/admin/exams/${data.exam.id}`)
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AdminShell title="Create Exam">
      <form onSubmit={handleSubmit} className="max-w-2xl space-y-5">

        {/* Basic info */}
        <Card>
          <CardHeader title="Basic Information" />
          <div className="p-5 space-y-4">
            <Input
              label="Exam Title *"
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="e.g. Introduction to Computer Science — 2025/2026"
              required
            />
            <div>
              <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="Optional exam description or instructions for students..."
                rows={3}
                className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Exam Type"
                options={EXAM_TYPE_OPTIONS}
                value={form.examType}
                onChange={(e) => set('examType', e.target.value)}
              />
              <Select
                label="Proctoring Level"
                options={PROCTORING_OPTIONS}
                value={form.proctoringLevel}
                onChange={(e) => set('proctoringLevel', e.target.value)}
              />
            </div>
          </div>
        </Card>

        {/* Timing & marks */}
        <Card>
          <CardHeader title="Timing & Marks" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Input
                label="Duration (minutes) *"
                type="number"
                value={form.duration}
                onChange={(e) => set('duration', e.target.value)}
                min={1}
                max={480}
              />
              <Input
                label="Total Marks *"
                type="number"
                value={form.totalMarks}
                onChange={(e) => set('totalMarks', e.target.value)}
                min={1}
              />
              <Input
                label="Pass Mark (%)"
                type="number"
                value={form.passMark}
                onChange={(e) => set('passMark', e.target.value)}
                min={0}
                max={100}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Start Time</label>
                <input
                  type="datetime-local"
                  value={form.startTime}
                  onChange={(e) => set('startTime', e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500 [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">End Time</label>
                <input
                  type="datetime-local"
                  value={form.endTime}
                  onChange={(e) => set('endTime', e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500 [color-scheme:dark]"
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Exam settings */}
        <Card>
          <CardHeader title="Exam Settings" />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between py-2 border-b border-[#2a3350]">
                <div>
                  <p className="text-sm text-[#e8eaf0] font-medium">Randomize Questions</p>
                  <p className="text-xs text-[#6b7494]">Shuffle order per student session</p>
                </div>
                <Toggle checked={form.randomizeQuestions} onChange={(v) => set('randomizeQuestions', v)} />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#2a3350]">
                <div>
                  <p className="text-sm text-[#e8eaf0] font-medium">Randomize Options</p>
                  <p className="text-xs text-[#6b7494]">Shuffle MCQ answer choices</p>
                </div>
                <Toggle checked={form.randomizeOptions} onChange={(v) => set('randomizeOptions', v)} />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#2a3350]">
                <div>
                  <p className="text-sm text-[#e8eaf0] font-medium">Allow Answer Review</p>
                  <p className="text-xs text-[#6b7494]">Show correct answers after results release</p>
                </div>
                <Toggle checked={form.allowReview} onChange={(v) => set('allowReview', v)} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2">
              <Input
                label="Max Attempts"
                type="number"
                value={form.maxAttempts}
                onChange={(e) => set('maxAttempts', e.target.value)}
                min={1}
                hint="1 = no retakes"
              />
              <Input
                label="Retake Cooldown (min)"
                type="number"
                value={form.retakeCooldownMinutes}
                onChange={(e) => set('retakeCooldownMinutes', e.target.value)}
                min={0}
                hint="0 = no cooldown"
              />
              <Input
                label="Max Extension (min)"
                type="number"
                value={form.maxExtensionMinutes}
                onChange={(e) => set('maxExtensionMinutes', e.target.value)}
                min={0}
                hint="Per student cap"
              />
            </div>

            <Select
              label="Result Release Mode"
              options={RELEASE_MODE_OPTIONS}
              value={form.resultReleaseMode}
              onChange={(e) => set('resultReleaseMode', e.target.value)}
            />
          </div>
        </Card>

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <Button type="submit" loading={loading}>
            Create Exam
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </AdminShell>
  )
}
