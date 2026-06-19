'use client'

import { useEffect, useState } from 'react'
import { clsx } from 'clsx'

interface ViolationToastProps {
  message: string | null
  severity?: 'warning' | 'critical'
  onDismiss?: () => void
}

export function ViolationToast({ message, severity = 'warning', onDismiss }: ViolationToastProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (message) {
      setVisible(true)
      const timer = setTimeout(() => {
        setVisible(false)
        onDismiss?.()
      }, severity === 'critical' ? 8000 : 5000)
      return () => clearTimeout(timer)
    } else {
      setVisible(false)
    }
  }, [message, severity, onDismiss])

  if (!message || !visible) return null

  return (
    <div
      className={clsx(
        'fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-md w-full mx-4 px-4 py-3 rounded-xl shadow-2xl',
        'flex items-start gap-3 border',
        'transition-all duration-300',
        severity === 'critical'
          ? 'bg-red-900/95 border-red-500/50 text-red-100'
          : 'bg-amber-900/95 border-amber-500/50 text-amber-100'
      )}
      role="alert"
    >
      {/* Icon */}
      <div className={clsx(
        'w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
        severity === 'critical' ? 'bg-red-500/30' : 'bg-amber-500/30'
      )}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
      </div>

      {/* Message */}
      <p className="text-sm font-medium leading-snug flex-1">{message}</p>

      {/* Dismiss */}
      <button
        onClick={() => { setVisible(false); onDismiss?.() }}
        className="text-current opacity-60 hover:opacity-100 transition-opacity flex-shrink-0"
        aria-label="Dismiss"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 6 6 18M6 6l12 12"/>
        </svg>
      </button>
    </div>
  )
}
