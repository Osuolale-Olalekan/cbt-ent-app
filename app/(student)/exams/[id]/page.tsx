'use client'

import { useEffect, useState, useCallback, Suspense } from 'react'
import { useRouter, useParams, useSearchParams } from 'next/navigation'
import { useAntiCheat } from '@/hooks/useAntiCheat'
import { useExamTimer } from '@/hooks/useExamTimer'
import { useAnswerSync } from '@/hooks/useAnswerSync'
import { useSocket, useHeartbeat } from '@/hooks/useSocket'
import { QuestionNavigator } from '@/components/exam/QuestionNavigator'
import { SubmitConfirmModal } from '@/components/exam/SubmitConfirmModal'
import { ViolationToast } from '@/components/exam/ViolationToast'
import { TimerDisplay } from '@/components/exam/TimerDisplay'
import { FaceProctor } from '@/components/exam/FaceProctor'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface Question {
  id: string
  type: string
  question: string
  options: Array<{ id: string; text: string }> | null
  marks: number
  difficulty: string
  mediaUrl: string | null
}

interface ExamData {
  sessionId: string
  examTitle: string
  questions: Question[]
  totalMarks: number
  proctoringLevel: string
  settings: { allowReview: boolean }
}

const SESSION_KEY = (sessionId: string) => `examcore_session_${sessionId}`

function ExamContent() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  const examId = params.id as string
  const sessionId = searchParams.get('session') ?? ''
  const initialSeconds = parseInt(searchParams.get('t') ?? '3600', 10)

  const [examData, setExamData] = useState<ExamData | null>(null)
  const [currentQ, setCurrentQ] = useState(0)
  const [flaggedIndexes, setFlaggedIndexes] = useState<number[]>([])
  const [showSubmitModal, setShowSubmitModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [violation, setViolation] = useState<{ message: string; severity: 'warning' | 'critical' } | null>(null)
  const [theoryDraft, setTheoryDraft] = useState<Record<string, string>>({})

  const { saveAnswer, getAnswer, flushAll, answeredCount } = useAnswerSync(sessionId)

  // ── Submit handler ────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async () => {
    if (submitting || !sessionId) return
    setSubmitting(true)
    setShowSubmitModal(false)

    try {
      // 1. Flush any theory answer drafts from local state → Redis
      for (const [qId, ans] of Object.entries(theoryDraft)) {
        if (ans.trim()) await saveAnswer(qId, ans)
      }

      // 2. Force-flush any pending answers that haven't reached the server yet
      await flushAll()

      // 3. Submit to server (server does its own flush + grade)
      const res = await fetchWithAuth('/api/exam-session/submit', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ sessionId }),
      })
      const data = await res.json()

      // Clean up session storage after successful submit
      sessionStorage.removeItem(`examcore_session_${sessionId}`)

      if (res.ok && data.result?.id) {
        router.replace(`/results/${data.result.id}`)
      } else if (res.ok) {
        // Theory-only exam — result pending manual grading
        router.replace('/student/results?submitted=1')
      } else {
        alert(data.error ?? 'Submission failed. Please try again.')
        setSubmitting(false)
      }
    } catch {
      alert('Network error during submission. Please check your connection and try again.')
      setSubmitting(false)
    }
  }, [sessionId, submitting, router, theoryDraft, saveAnswer, flushAll])

  // ── Timer ─────────────────────────────────────────────────────────────────
  const { formatted: timerFormatted, isLow, isCritical, extendTime } = useExamTimer({
    sessionId,
    initialSeconds,
    onExpired: handleSubmit,
  })

  // ── Anti-cheat ────────────────────────────────────────────────────────────
  const VIOLATION_MESSAGES: Record<string, string> = {
    tab_switch:            '⚠ Tab switch detected — this violation has been logged.',
    fullscreen_exit:       '⚠ Fullscreen exited — please return to fullscreen mode.',
    devtools_opened:       '⚠ Developer tools are not permitted during the exam.',
    attempted_browser_close: '⚠ Attempting to leave the exam page has been logged.',
    face_not_detected:     '⚠ Your face is not visible — ensure you are in front of the camera.',
    multiple_faces:        '🚨 Multiple faces detected — this is a critical violation.',
  }

  useAntiCheat({
    sessionId,
    enabled: !!sessionId,
    onViolation: (type, autoSubmit) => {
      setViolation({
        message: VIOLATION_MESSAGES[type] ?? `⚠ Violation detected: ${type.replace(/_/g, ' ')}`,
        severity: autoSubmit ? 'critical' : 'warning',
      })
      if (autoSubmit) {
        setTimeout(handleSubmit, 2500)
      }
    },
    onAutoSubmit: () => handleSubmit(),
  })

  // ── Socket.io (timer sync + force submit from admin) ──────────────────────
  const { emit, connected } = useSocket({
    examId,
    sessionId,
    role: 'student',
    enabled: !!sessionId,
    // Server-pushed force submit (admin triggered) → submit immediately
    onForceSubmit: useCallback((reason: string) => {
      setViolation({ message: `⛔ ${reason} — your exam is being submitted.`, severity: 'critical' })
      setTimeout(handleSubmit, 2000)
    }, [handleSubmit]),
    // Server-pushed time extension → update the timer immediately
    onTimeExtended: useCallback((extraMinutes: number, newEndTimestamp: number) => {
      extendTime(extraMinutes * 60)
      setViolation({
        message: `ℹ Your exam time has been extended by ${extraMinutes} minute${extraMinutes !== 1 ? 's' : ''}.`,
        severity: 'warning',
      })
    }, [extendTime]),
    // Server-pushed warning from invigilator
    onWarning: useCallback((message: string) => {
      setViolation({ message, severity: 'warning' })
    }, []),
  })

  useHeartbeat(emit, sessionId, answeredCount)

  // ── Load exam data from sessionStorage (written by lobby page) ────────────
  useEffect(() => {
    if (!sessionId) {
      router.replace('/student/exams')
      return
    }

    const stored = sessionStorage.getItem(SESSION_KEY(sessionId))
    if (stored) {
      try {
        setExamData(JSON.parse(stored))
        return
      } catch {
        sessionStorage.removeItem(SESSION_KEY(sessionId))
      }
    }

    // Recovery fallback: re-call start endpoint (returns same session, same questions)
    fetchWithAuth('/api/exam-session/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ examId, userAgent: navigator.userAgent }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.questions) {
          const payload: ExamData = {
            sessionId:       d.sessionId,
            examTitle:       d.examTitle,
            questions:       d.questions,
            totalMarks:      d.totalMarks,
            proctoringLevel: d.proctoringLevel,
            settings:        d.settings,
          }
          sessionStorage.setItem(SESSION_KEY(d.sessionId), JSON.stringify(payload))
          setExamData(payload)
        } else {
          router.replace('/student/exams')
        }
      })
      .catch(() => router.replace('/student/exams'))
  }, [sessionId, examId, router])

  // ── Loading state ─────────────────────────────────────────────────────────
  if (!examData) {
    return (
      <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-[#9aa3c0]">Loading exam...</p>
        </div>
      </div>
    )
  }

  const questions = examData.questions
  const q = questions[currentQ]
  if (!q) return null

  const selectedAnswer = getAnswer(q.id)
  const answeredQuestionIds = questions
    .map((_, i) => getAnswer(questions[i].id) !== undefined ? String(i) : null)
    .filter(Boolean) as string[]

  const handleOptionSelect = async (optionId: string) => {
    await saveAnswer(q.id, optionId)
  }

  const handleTheoryBlur = async () => {
    const val = theoryDraft[q.id]
    if (val?.trim()) await saveAnswer(q.id, val)
  }

  const toggleFlag = (idx: number) => {
    setFlaggedIndexes((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0d14] flex flex-col overflow-hidden select-none">
      {/* Violation toast */}
      <ViolationToast
        message={violation?.message ?? null}
        severity={violation?.severity}
        onDismiss={() => setViolation(null)}
      />

      {/* Submit confirmation modal */}
      <SubmitConfirmModal
        open={showSubmitModal}
        onConfirm={handleSubmit}
        onCancel={() => setShowSubmitModal(false)}
        totalQuestions={questions.length}
        answeredCount={answeredCount}
        flaggedCount={flaggedIndexes.length}
        submitting={submitting}
      />

      {/* AI face proctoring (if enabled) */}
      <FaceProctor
        sessionId={sessionId}
        examId={examId}
        enabled={examData.proctoringLevel === 'ai' || examData.proctoringLevel === 'full'}
        onViolation={(type) => {
          setViolation({
            message: VIOLATION_MESSAGES[type] ?? `⚠ Proctoring violation: ${type}`,
            severity: type === 'multiple_faces' ? 'critical' : 'warning',
          })
        }}
      />

      {/* ── Top bar (isolated — no nav) ─────────────────────────────────── */}
      <header className="bg-[#0f1320] border-b border-[#2a3350] px-4 py-3 flex items-center gap-3 flex-shrink-0 z-20">
        <div className="flex items-center gap-2 mr-auto min-w-0">
          <div className="w-6 h-6 bg-blue-600 rounded-md flex items-center justify-center flex-shrink-0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#e8eaf0] truncate">{examData.examTitle}</p>
            <p className="text-[10px] text-[#6b7494]">
              Q{currentQ + 1}/{questions.length} · {answeredCount} answered
              {connected && <span className="ml-1 text-emerald-400">· live</span>}
            </p>
          </div>
        </div>

        <TimerDisplay formatted={timerFormatted} isLow={isLow} isCritical={isCritical} />

        <button
          onClick={() => setShowSubmitModal(true)}
          disabled={submitting}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
        >
          {submitting ? 'Submitting...' : 'Submit'}
        </button>
      </header>

      {/* ── Main layout ────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Question content */}
        <main className="flex-1 overflow-y-auto p-5 md:p-8 exam-question-content">
          {/* Meta row */}
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <span className="px-2.5 py-1 bg-[#1e2640] border border-[#2a3350] rounded-lg font-mono text-xs font-bold text-[#9aa3c0]">
              Q{currentQ + 1}
            </span>
            <span className="px-2 py-0.5 bg-[#1e2640] border border-[#2a3350] rounded-full text-xs text-[#6b7494] capitalize">
              {q.type.replace('_', ' ')}
            </span>
            <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-xs text-emerald-400">
              {q.marks} mark{q.marks !== 1 ? 's' : ''}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-xs border capitalize ml-auto ${
              q.difficulty === 'easy'   ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : q.difficulty === 'hard' || q.difficulty === 'expert'
                ? 'bg-red-500/10 border-red-500/20 text-red-400'
                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            }`}>
              {q.difficulty}
            </span>
            <button
              onClick={() => toggleFlag(currentQ)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                flaggedIndexes.includes(currentQ)
                  ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                  : 'bg-transparent border-[#2a3350] text-[#6b7494] hover:text-[#9aa3c0]'
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/>
                <line x1="4" y1="22" x2="4" y2="15"/>
              </svg>
              {flaggedIndexes.includes(currentQ) ? 'Flagged' : 'Flag'}
            </button>
          </div>

          {/* Question text */}
          <div className="bg-[#141929] border border-[#2a3350] rounded-xl p-5 mb-5">
            {q.mediaUrl && (
              <img src={q.mediaUrl} alt="Question media" className="w-full rounded-lg mb-4 max-h-64 object-contain" />
            )}
            <p className="text-base text-[#e8eaf0] leading-relaxed font-medium">{q.question}</p>
          </div>

          {/* MCQ / True-False options */}
          {(q.type === 'mcq' || q.type === 'true_false' || q.type === 'image_based') && q.options && (
            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const isSelected = selectedAnswer === opt.id
                return (
                  <button
                    key={opt.id}
                    onClick={() => handleOptionSelect(opt.id)}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all ${
                      isSelected
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-[#2a3350] bg-[#141929] hover:border-[#3a4a6a] hover:bg-[#0f1320]'
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                      isSelected ? 'border-blue-500 bg-blue-500 text-white' : 'border-[#3a4a6a] text-[#6b7494]'
                    }`}>
                      {isSelected ? (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      ) : String.fromCharCode(65 + idx)}
                    </div>
                    <span className={`text-sm font-medium ${isSelected ? 'text-[#e8eaf0]' : 'text-[#9aa3c0]'}`}>
                      {opt.text}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {/* Multi-select */}
          {q.type === 'multi_select' && q.options && (
            <div className="space-y-2.5">
              {q.options.map((opt) => {
                const current = selectedAnswer ? (JSON.parse(selectedAnswer) as string[]) : []
                const isChecked = current.includes(opt.id)
                const toggle = () => {
                  const updated = isChecked
                    ? current.filter((x) => x !== opt.id)
                    : [...current, opt.id]
                  saveAnswer(q.id, JSON.stringify(updated))
                }
                return (
                  <button key={opt.id} onClick={toggle}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left transition-all ${
                      isChecked ? 'border-blue-500 bg-blue-500/10' : 'border-[#2a3350] bg-[#141929] hover:border-[#3a4a6a]'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                      isChecked ? 'border-blue-500 bg-blue-500' : 'border-[#3a4a6a]'
                    }`}>
                      {isChecked && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}
                    </div>
                    <span className="text-sm font-medium text-[#9aa3c0]">{opt.text}</span>
                  </button>
                )
              })}
              <p className="text-xs text-[#6b7494]">Select all correct answers. Partial marking applies.</p>
            </div>
          )}

          {/* Fill blank */}
          {q.type === 'fill_blank' && (
            <input
              type="text"
              value={selectedAnswer ?? ''}
              onChange={(e) => saveAnswer(q.id, e.target.value)}
              placeholder="Type your answer here..."
              className="w-full px-4 py-3 bg-[#141929] border border-[#2a3350] rounded-xl text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500 placeholder:text-[#6b7494]"
            />
          )}

          {/* Theory / Essay */}
          {q.type === 'theory' && (
            <div>
              <textarea
                value={theoryDraft[q.id] ?? selectedAnswer ?? ''}
                onChange={(e) => setTheoryDraft((p) => ({ ...p, [q.id]: e.target.value }))}
                onBlur={handleTheoryBlur}
                placeholder="Write your answer here. Progress is saved automatically when you leave this question."
                rows={12}
                className="w-full px-4 py-3 bg-[#141929] border border-[#2a3350] rounded-xl text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500 placeholder:text-[#6b7494] resize-none leading-relaxed"
              />
              <div className="flex justify-between mt-2 text-xs text-[#6b7494]">
                <span>{(theoryDraft[q.id] ?? selectedAnswer ?? '').length} characters</span>
                <span>Auto-saved on blur</span>
              </div>
            </div>
          )}

          {/* Navigation buttons */}
          <div className="flex justify-between mt-8">
            <button
              onClick={() => setCurrentQ((q) => Math.max(0, q - 1))}
              disabled={currentQ === 0}
              className="flex items-center gap-2 px-4 py-2 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← Previous
            </button>
            {currentQ < questions.length - 1 ? (
              <button
                onClick={() => setCurrentQ((q) => q + 1)}
                className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Next Question →
              </button>
            ) : (
              <button
                onClick={() => setShowSubmitModal(true)}
                className="flex items-center gap-2 px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Review & Submit
              </button>
            )}
          </div>
        </main>

        {/* Right sidebar — Question Navigator */}
        <aside className="hidden lg:flex flex-col w-56 bg-[#0f1320] border-l border-[#2a3350] p-4 overflow-y-auto">
          <QuestionNavigator
            total={questions.length}
            current={currentQ}
            answered={answeredQuestionIds}
            flagged={flaggedIndexes}
            onNavigate={setCurrentQ}
          />
        </aside>
      </div>
    </div>
  )
}

// Suspense boundary required by Next.js 15 for useSearchParams in client components
export default function ExamPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-[#9aa3c0]">Loading exam...</p>
        </div>
      </div>
    }>
      <ExamContent />
    </Suspense>
  )
}
