'use client'

import { useEffect, useRef, useCallback } from 'react'

export type ViolationType =
  | 'tab_switch'
  | 'fullscreen_exit'
  | 'face_not_detected'
  | 'multiple_faces'
  | 'devtools_opened'
  | 'attempted_browser_close'
  | 'ip_change'
  | 'disconnect'

interface UseAntiCheatOptions {
  sessionId:     string
  enabled:       boolean
  modalOpen?:    boolean
  onViolation?:  (type: ViolationType, autoSubmit: boolean) => void
  onAutoSubmit?: (reason: ViolationType) => void
}

export function useAntiCheat({
  sessionId,
  enabled,
  modalOpen = false,
  onViolation,
  onAutoSubmit,
}: UseAntiCheatOptions) {
  const tabSwitchCount     = useRef(0)
  const isReporting        = useRef(false)
  const fullscreenGrace    = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressFullscreen = useRef(false)
  const fullscreenEntered  = useRef(false) // ← tracks if WE requested fullscreen

  // Store callbacks in refs so the effect never re-runs when they change
  // This is the key fix — inline arrow functions in the parent change every
  // render, which was causing the effect to re-run and re-trigger fullscreen
  const onViolationRef  = useRef(onViolation)
  const onAutoSubmitRef = useRef(onAutoSubmit)
  const sessionIdRef    = useRef(sessionId)

  useEffect(() => { onViolationRef.current  = onViolation  }, [onViolation])
  useEffect(() => { onAutoSubmitRef.current = onAutoSubmit }, [onAutoSubmit])
  useEffect(() => { sessionIdRef.current    = sessionId    }, [sessionId])
  useEffect(() => { suppressFullscreen.current = modalOpen }, [modalOpen])

  // logViolation uses refs only — stable reference, never changes
  const logViolation = useCallback(
    async (type: ViolationType, severity: 'warning' | 'critical' = 'warning') => {
      if (!enabled || isReporting.current) return
      isReporting.current = true

      try {
        const res = await fetch('/api/proctoring/violation', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ sessionId: sessionIdRef.current, type, severity }),
        })

        const data = await res.json()
        onViolationRef.current?.(type, data.autoSubmit ?? false)

        if (data.autoSubmit) {
          onAutoSubmitRef.current?.(type)
        }
      } catch {
        console.error('[AntiCheat] Failed to log violation:', type)
      } finally {
        isReporting.current = false
      }
    },
    [enabled] // ← only depends on enabled now, not on callbacks
  )

  useEffect(() => {
    if (!enabled) return

    // ── 1. Fullscreen enforcement ──────────────────────────────────────────
    const enterFullscreen = () => {
      if (document.fullscreenElement) return // already fullscreen — don't re-request
      fullscreenEntered.current = false
      document.documentElement.requestFullscreen?.().catch(() => {})
    }

    enterFullscreen()

    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        // Fullscreen entered — cancel any pending violation timer
        fullscreenEntered.current = true
        if (fullscreenGrace.current) {
          clearTimeout(fullscreenGrace.current)
          fullscreenGrace.current = null
        }
        return
      }

      // Fullscreen exited — only react if we had previously entered it
      // (avoids false positives on initial load before fullscreen is granted)
      if (!fullscreenEntered.current) return
      if (fullscreenGrace.current) return // already have a pending check

      fullscreenGrace.current = setTimeout(() => {
        fullscreenGrace.current = null

        if (!document.fullscreenElement) {
          if (!suppressFullscreen.current) {
            logViolation('fullscreen_exit', 'warning')
          }
          setTimeout(enterFullscreen, 300)
        }
      }, 1500)
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)

    // ── 2. Tab / window visibility ─────────────────────────────────────────
    const onVisibilityChange = () => {
      if (document.hidden) {
        tabSwitchCount.current++
        const severity = tabSwitchCount.current >= 3 ? 'critical' : 'warning'
        logViolation('tab_switch', severity)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    // ── 3. Keyboard shortcut blocking ──────────────────────────────────────
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      const blocked =
        (ctrl && ['c', 'v', 'a', 'u', 's', 'p', 'i', 'j'].includes(e.key.toLowerCase())) ||
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (ctrl && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))

      if (blocked) {
        e.preventDefault()
        e.stopPropagation()
        logViolation('devtools_opened', 'warning')
      }
    }
    document.addEventListener('keydown', onKeyDown, true)

    // ── 4. Right-click disable ─────────────────────────────────────────────
    const onContextMenu = (e: MouseEvent) => e.preventDefault()
    document.addEventListener('contextmenu', onContextMenu)

    // ── 5. Attempt to close / navigate away ───────────────────────────────
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
      logViolation('attempted_browser_close', 'warning')
    }
    window.addEventListener('beforeunload', onBeforeUnload)

    // ── 6. Drag selection prevention via CSS ──────────────────────────────
    const style = document.createElement('style')
    style.id    = 'antichat-style'
    style.textContent = `
      .exam-question-content {
        user-select: none;
        -webkit-user-select: none;
        -moz-user-select: none;
      }
    `
    document.head.appendChild(style)

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.getElementById('antichat-style')?.remove()
      if (fullscreenGrace.current) clearTimeout(fullscreenGrace.current)
      if (document.fullscreenElement) document.exitFullscreen?.()
    }
  }, [enabled, logViolation]) // logViolation is now stable — this effect runs once
}