'use client'

import { clsx } from 'clsx'

interface TimerDisplayProps {
  formatted: string
  isLow: boolean
  isCritical: boolean
  className?: string
}

export function TimerDisplay({ formatted, isLow, isCritical, className }: TimerDisplayProps) {
  return (
    <div
      className={clsx(
        'flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-base font-bold transition-all',
        isCritical
          ? 'bg-red-500/10 border border-red-500/30 text-red-400'
          : isLow
          ? 'bg-amber-500/10 border border-amber-500/30 text-amber-400'
          : 'bg-[#141929] border border-[#2a3350] text-[#9aa3c0]',
        className
      )}
      role="timer"
      aria-live="polite"
      aria-label={`Time remaining: ${formatted}`}
    >
      {/* Clock icon */}
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className={clsx(isCritical && 'animate-pulse')}
      >
        <circle cx="12" cy="12" r="10"/>
        <polyline points="12 6 12 12 16 14"/>
      </svg>

      <span className={clsx(isCritical && 'animate-pulse')}>{formatted}</span>

      {isLow && !isCritical && (
        <span className="text-[10px] font-sans font-semibold text-amber-400/70 hidden sm:inline">
          LOW
        </span>
      )}
    </div>
  )
}

// ─── Compact inline version ───────────────────────────────────────────────────
interface InlineTimerProps {
  secondsLeft: number
  formatted: string
  isLow: boolean
  isCritical: boolean
}

export function InlineTimer({ formatted, isLow, isCritical }: InlineTimerProps) {
  return (
    <span
      className={clsx(
        'font-mono font-bold text-sm',
        isCritical ? 'text-red-400' : isLow ? 'text-amber-400' : 'text-[#9aa3c0]'
      )}
    >
      {formatted}
    </span>
  )
}
