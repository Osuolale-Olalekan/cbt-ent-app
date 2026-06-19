'use client'

interface SubmitConfirmModalProps {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
  totalQuestions: number
  answeredCount: number
  flaggedCount: number
  submitting: boolean
}

export function SubmitConfirmModal({
  open,
  onConfirm,
  onCancel,
  totalQuestions,
  answeredCount,
  flaggedCount,
  submitting,
}: SubmitConfirmModalProps) {
  if (!open) return null

  const unanswered = totalQuestions - answeredCount
  const hasWarning = unanswered > 0 || flaggedCount > 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#141929] border border-[#2a3350] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        {/* Icon */}
        <div className="flex justify-center mb-4">
          <div className={`w-14 h-14 rounded-full flex items-center justify-center ${
            hasWarning ? 'bg-amber-500/20' : 'bg-emerald-500/20'
          }`}>
            {hasWarning ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#22d3a0" strokeWidth="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
            )}
          </div>
        </div>

        <h3 className="text-base font-bold text-[#e8eaf0] text-center mb-1">
          Submit Exam?
        </h3>
        <p className="text-xs text-[#6b7494] text-center mb-5">
          This action cannot be undone.
        </p>

        {/* Summary grid */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          {[
            { label: 'Total',      value: totalQuestions, color: 'text-[#e8eaf0]' },
            { label: 'Answered',   value: answeredCount,  color: 'text-emerald-400' },
            { label: 'Unanswered', value: unanswered,     color: unanswered > 0 ? 'text-red-400' : 'text-[#6b7494]' },
          ].map((s) => (
            <div key={s.label} className="bg-[#0f1320] rounded-xl p-3 text-center">
              <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-[10px] text-[#6b7494] mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Warnings */}
        {unanswered > 0 && (
          <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg mb-3">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" className="flex-shrink-0 mt-0.5">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p className="text-xs text-red-400">
              {unanswered} question{unanswered > 1 ? 's' : ''} unanswered. Unanswered questions receive 0 marks.
            </p>
          </div>
        )}

        {flaggedCount > 0 && (
          <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg mb-3">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" className="flex-shrink-0 mt-0.5">
              <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/>
              <line x1="4" y1="22" x2="4" y2="15"/>
            </svg>
            <p className="text-xs text-amber-400">
              {flaggedCount} question{flaggedCount > 1 ? 's' : ''} flagged for review. Review before submitting.
            </p>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-3 mt-2">
          <button
            onClick={onCancel}
            disabled={submitting}
            className="flex-1 py-2.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm font-medium rounded-lg hover:bg-[#252d4a] transition-colors disabled:opacity-50"
          >
            Review Answers
          </button>
          <button
            onClick={onConfirm}
            disabled={submitting}
            className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting && (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            )}
            {submitting ? 'Submitting...' : 'Submit Now'}
          </button>
        </div>
      </div>
    </div>
  )
}
