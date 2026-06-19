'use client'

import { clsx } from 'clsx'

interface QuestionNavigatorProps {
  total: number
  current: number
  answered: string[]   // question IDs
  flagged: number[]    // question indexes
  onNavigate: (index: number) => void
}

export function QuestionNavigator({
  total,
  current,
  answered,
  flagged,
  onNavigate,
}: QuestionNavigatorProps) {
  const answeredCount = answered.length
  const unansweredCount = total - answeredCount
  const flaggedCount = flagged.length

  return (
    <div className="flex flex-col h-full">
      <p className="text-xs font-bold text-[#9aa3c0] uppercase tracking-wider mb-3">
        Question Navigator
      </p>

      {/* Grid of question buttons */}
      <div className="grid grid-cols-5 gap-1.5 mb-4">
        {Array.from({ length: total }).map((_, i) => {
          const isCurrent  = i === current
          const isAnswered = answered.includes(String(i))
          const isFlagged  = flagged.includes(i)

          return (
            <button
              key={i}
              onClick={() => onNavigate(i)}
              className={clsx(
                'aspect-square rounded-md text-xs font-bold transition-all border focus:outline-none focus:ring-1 focus:ring-blue-500',
                isCurrent   && 'bg-blue-600 border-blue-600 text-white shadow-md scale-105',
                !isCurrent && isFlagged  && 'bg-amber-500/20 border-amber-500/40 text-amber-400',
                !isCurrent && !isFlagged && isAnswered  && 'bg-blue-500/20 border-blue-500/40 text-blue-400',
                !isCurrent && !isFlagged && !isAnswered && 'bg-[#141929] border-[#2a3350] text-[#6b7494] hover:border-[#3a4a6a] hover:text-[#9aa3c0]'
              )}
              aria-label={`Question ${i + 1}${isAnswered ? ' (answered)' : ''}${isFlagged ? ' (flagged)' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
            >
              {i + 1}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="space-y-1.5 mb-4">
        {[
          { color: 'bg-blue-600',          label: 'Current' },
          { color: 'bg-blue-500/20 border border-blue-500/40',  label: `Answered (${answeredCount})` },
          { color: 'bg-amber-500/20 border border-amber-500/40', label: `Flagged (${flaggedCount})` },
          { color: 'bg-[#141929] border border-[#2a3350]',      label: `Unanswered (${unansweredCount})` },
        ].map((item) => (
          <div key={item.label} className="flex items-center gap-2 text-xs text-[#6b7494]">
            <div className={clsx('w-3 h-3 rounded flex-shrink-0', item.color)} />
            {item.label}
          </div>
        ))}
      </div>

      {/* Progress bar */}
      <div className="mt-auto">
        <div className="flex justify-between text-xs text-[#6b7494] mb-1.5">
          <span>Progress</span>
          <span>{answeredCount}/{total}</span>
        </div>
        <div className="h-1.5 bg-[#1e2640] rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-700"
            style={{ width: `${(answeredCount / total) * 100}%` }}
          />
        </div>
        <p className="text-[10px] text-[#6b7494] mt-2 text-center">
          {Math.round((answeredCount / total) * 100)}% complete
        </p>
      </div>
    </div>
  )
}
