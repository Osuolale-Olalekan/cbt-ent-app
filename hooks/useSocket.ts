'use client'

import { useEffect, useRef, useState, useCallback } from 'react'

type SocketInstance = {
  on: (event: string, listener: (...args: unknown[]) => void) => void
  off: (event: string, listener: (...args: unknown[]) => void) => void
  emit: (event: string, payload: unknown) => void
  connected: boolean
  disconnect: () => void
  id: string
}

interface UseSocketOptions {
  examId: string
  sessionId: string
  role: 'student' | 'admin' | 'invigilator'
  enabled?: boolean
  onForceSubmit?: (reason: string) => void
  onTimeExtended?: (extraMinutes: number, newEndTimestamp: number) => void
  onWarning?: (message: string, level: string) => void
}

interface UseSocketReturn {
  connected: boolean
  emit: (event: string, payload: unknown) => void
}

export function useSocket({
  examId,
  sessionId,
  role,
  enabled = true,
  onForceSubmit,
  onTimeExtended,
  onWarning,
}: UseSocketOptions): UseSocketReturn {
  const socketRef = useRef<SocketInstance | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!enabled || !examId || !sessionId) return

    let active = true

    const connect = async () => {
      try {
        // Dynamic import prevents SSR issues
        const { io } = await import('socket.io-client')

        const socket = io(window.location.origin, {
          transports:          ['websocket', 'polling'],
          withCredentials:     true,
          reconnection:        true,
          reconnectionAttempts: 5,
          reconnectionDelay:   2000,
        }) as unknown as SocketInstance

        socket.on('connect', () => {
          if (!active) return
          setConnected(true)
          // Join the appropriate exam room
          socket.emit('join:exam', { examId, sessionId, role })
        })

        socket.on('disconnect', () => {
          if (!active) return
          setConnected(false)
        })

        socket.on('connect_error', () => {
          if (!active) return
          setConnected(false)
        })

        // Server → Student: force submit
        socket.on('exam:force_submit', (payload: unknown) => {
          const p = payload as { reason: string }
          onForceSubmit?.(p.reason ?? 'Submitted by invigilator')
        })

        // Server → Student: time extended
        socket.on('time:extended', (payload: unknown) => {
          const p = payload as { extraMinutes: number; newEndTimestamp: number; grantedBy: string }
          onTimeExtended?.(p.extraMinutes, p.newEndTimestamp)
        })

        // Server → Student: warning
        socket.on('warning:issued', (payload: unknown) => {
          const p = payload as { message: string; level: string }
          onWarning?.(p.message, p.level)
        })

        socketRef.current = socket
      } catch (err) {
        // Socket.io unavailable (Vercel serverless) — SSE polling handles monitoring
        console.info('[useSocket] Socket.io not available, falling back to SSE for monitoring')
      }
    }

    connect()

    return () => {
      active = false
      socketRef.current?.disconnect()
      socketRef.current = null
      setConnected(false)
    }
  }, [examId, sessionId, role, enabled, onForceSubmit, onTimeExtended, onWarning])

  const emit = useCallback((event: string, payload: unknown) => {
    socketRef.current?.emit(event, payload)
  }, [])

  return { connected, emit }
}

// ─── Heartbeat hook ────────────────────────────────────────────────────────────

export function useHeartbeat(
  emit: UseSocketReturn['emit'],
  sessionId: string,
  answeredCount: number,
  intervalMs = 15_000
) {
  useEffect(() => {
    if (!sessionId) return
    const timer = setInterval(() => {
      emit('heartbeat', { sessionId, timestamp: Date.now(), answeredCount })
    }, intervalMs)
    return () => clearInterval(timer)
  }, [emit, sessionId, answeredCount, intervalMs])
}
