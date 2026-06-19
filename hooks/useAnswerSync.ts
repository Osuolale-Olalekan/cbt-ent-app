'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface Answer {
  questionId:    string
  answer:        string
  savedToServer: boolean
  savedAt:       number
}

const STORAGE_KEY = (sessionId: string) => `cbt_answers_${sessionId}`

export function useAnswerSync(sessionId: string) {
  const [answers, setAnswers]   = useState<Record<string, Answer>>({})
  const [isOnline, setIsOnline] = useState(true)
  const pendingSync  = useRef<Record<string, string>>({})
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Restore from localStorage on mount (offline / page-refresh recovery)
  useEffect(() => {
    if (!sessionId) return
    const stored = localStorage.getItem(STORAGE_KEY(sessionId))
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Record<string, Answer>
        setAnswers(parsed)
        // Re-queue anything that wasn't confirmed saved
        pendingSync.current = Object.fromEntries(
          Object.entries(parsed)
            .filter(([, v]) => !v.savedToServer)
            .map(([k, v]) => [k, v.answer])
        )
      } catch {
        localStorage.removeItem(STORAGE_KEY(sessionId))
      }
    }
  }, [sessionId])

  // Online / offline listeners
  useEffect(() => {
    const onOnline  = () => { setIsOnline(true);  syncPending() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online',  onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online',  onOnline)
      window.removeEventListener('offline', onOffline)
    }
  })

  const saveToServer = useCallback(async (questionId: string, answer: string): Promise<boolean> => {
    if (!sessionId) return false
    try {
      const res = await fetchWithAuth('/api/exam-session/save-answer', {
  method:  'POST',
  headers: { 'Content-Type': 'application/json' },
  body:    JSON.stringify({ sessionId, questionId, answer }),
})
      // const res = await fetch('/api/exam-session/save-answer', {
      //   method:  'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body:    JSON.stringify({ sessionId, questionId, answer }),
      // })
      return res.ok
    } catch {
      return false
    }
  }, [sessionId])

  const syncPending = useCallback(async () => {
    const pending = { ...pendingSync.current }
    for (const [questionId, answer] of Object.entries(pending)) {
      const saved = await saveToServer(questionId, answer)
      if (saved) {
        delete pendingSync.current[questionId]
        setAnswers((prev) => ({
          ...prev,
          [questionId]: { ...prev[questionId], savedToServer: true },
        }))
      }
    }
  }, [saveToServer])

  // Background flush every 30 seconds (BullMQ-style periodic sync)
  useEffect(() => {
    if (!sessionId) return
    syncTimerRef.current = setInterval(syncPending, 30_000)
    return () => { if (syncTimerRef.current) clearInterval(syncTimerRef.current) }
  }, [sessionId, syncPending])

  const saveAnswer = useCallback(
    async (questionId: string, answer: string) => {
      if (!sessionId) return
      const now = Date.now()
      const record: Answer = { questionId, answer, savedToServer: false, savedAt: now }

      // Optimistic update in memory
      setAnswers((prev) => {
        const updated = { ...prev, [questionId]: record }
        // Persist to localStorage for offline / refresh recovery
        localStorage.setItem(STORAGE_KEY(sessionId), JSON.stringify(updated))
        return updated
      })

      if (isOnline) {
        const saved = await saveToServer(questionId, answer)
        if (saved) {
          setAnswers((prev) => ({
            ...prev,
            [questionId]: { ...record, savedToServer: true },
          }))
          delete pendingSync.current[questionId]
        } else {
          pendingSync.current[questionId] = answer
        }
      } else {
        pendingSync.current[questionId] = answer
      }
    },
    [sessionId, isOnline, saveToServer]
  )

  const getAnswer = useCallback(
    (questionId: string): string | undefined => answers[questionId]?.answer,
    [answers]
  )

  // Force-flush all pending to server (called before submit)
  const flushAll = useCallback(async (): Promise<void> => {
    const all = { ...pendingSync.current }
    for (const [questionId, answer] of Object.entries(all)) {
      const saved = await saveToServer(questionId, answer)
      if (saved) {
        delete pendingSync.current[questionId]
        setAnswers((prev) => ({
          ...prev,
          [questionId]: { ...prev[questionId], savedToServer: true },
        }))
      }
    }
  }, [saveToServer])

  const clearLocalStorage = useCallback(() => {
    if (sessionId) localStorage.removeItem(STORAGE_KEY(sessionId))
  }, [sessionId])

  const answeredCount = Object.keys(answers).length
  const allSynced     = Object.values(answers).every((a) => a.savedToServer)

  return {
    saveAnswer,
    getAnswer,
    flushAll,
    answers,
    answeredCount,
    allSynced,
    isOnline,
    clearLocalStorage,
  }
}
