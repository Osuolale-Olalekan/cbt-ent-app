'use client'

import { useEffect, useRef, useState, useCallback } from 'react'

interface UseExamTimerOptions {
  sessionId: string
  initialSeconds: number
  onExpired: () => void
  syncIntervalMs?: number
}

export function useExamTimer({
  sessionId,
  initialSeconds,
  onExpired,
  syncIntervalMs = 30_000,
}: UseExamTimerOptions) {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
  const tickRef    = useRef<ReturnType<typeof setInterval> | null>(null)
  const syncRef    = useRef<ReturnType<typeof setInterval> | null>(null)
  const expiredRef = useRef(false)

  const expire = useCallback(() => {
    if (expiredRef.current) return
    expiredRef.current = true
    setSecondsLeft(0)
    if (tickRef.current)  clearInterval(tickRef.current)
    if (syncRef.current)  clearInterval(syncRef.current)
    onExpired()
  }, [onExpired])

  // Client countdown (cosmetic — server enforces real deadline)
  useEffect(() => {
    if (initialSeconds <= 0) { expire(); return }

    tickRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) { expire(); return 0 }
        return prev - 1
      })
    }, 1000)

    return () => { if (tickRef.current) clearInterval(tickRef.current) }
  }, [initialSeconds, expire])

  // Periodic server sync — corrects drift and picks up time extensions
  useEffect(() => {
    if (!sessionId) return

    const sync = async () => {
      try {
        // FIX: correct URL path
        const res = await fetch(`/api/exam-session/${sessionId}/status`)
        if (!res.ok) return
        const { remainingSeconds, submitted } = await res.json()

        if (submitted) { expire(); return }
        if (typeof remainingSeconds !== 'number') return

        if (remainingSeconds <= 0) { expire(); return }

        // Accept server time if drift > 5s OR if time increased (extension granted)
        setSecondsLeft((prev) => {
          const drift = Math.abs(prev - remainingSeconds)
          // Always accept if server shows MORE time (extension) or large drift
          return (drift > 5 || remainingSeconds > prev) ? remainingSeconds : prev
        })
      } catch {
        // Network issue — keep client countdown going
      }
    }

    syncRef.current = setInterval(sync, syncIntervalMs)
    return () => { if (syncRef.current) clearInterval(syncRef.current) }
  }, [sessionId, syncIntervalMs, expire])

  // Allow external code to extend the timer (from socket event)
  const extendTime = useCallback((extraSeconds: number) => {
    setSecondsLeft((prev) => prev + extraSeconds)
  }, [])

  const formatTime = (s: number): string => {
    const h   = Math.floor(s / 3600)
    const m   = Math.floor((s % 3600) / 60)
    const sec = s % 60
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    }
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  }

  return {
    secondsLeft,
    formatted:  formatTime(Math.max(0, secondsLeft)),
    isLow:      secondsLeft <= 300 && secondsLeft > 60,
    isCritical: secondsLeft <= 60,
    extendTime,
  }
}
