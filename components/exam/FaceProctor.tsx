'use client'

import { fetchWithAuth } from '@/lib/fetchWithAuth'
import { useEffect, useRef, useCallback, useState } from 'react'

interface FaceProctorProps {
  sessionId: string
  examId: string
  enabled: boolean
  captureIntervalMs?: number  // random between 45-90s per spec
  onViolation?: (type: 'face_not_detected' | 'multiple_faces') => void
}

declare global {
  interface Window {
    faceapi: {
      nets: {
        tinyFaceDetector: { loadFromUri: (url: string) => Promise<void> }
      }
      detectAllFaces: (
        el: HTMLVideoElement,
        options: unknown
      ) => Promise<Array<unknown>>
      TinyFaceDetectorOptions: new (opts?: Record<string, unknown>) => unknown
    }
  }
}

export function FaceProctor({
  sessionId,
  examId,
  enabled,
  captureIntervalMs,
  onViolation,
}: FaceProctorProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const detectionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const snapshotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [faceApiLoaded, setFaceApiLoaded] = useState(false)
  const [status, setStatus] = useState<'loading' | 'active' | 'error'>('loading')

  // ── Load face-api.js from CDN ───────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return

    const script = document.createElement('script')
    script.src = 'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js'
    script.async = true
    script.onload = async () => {
      try {
        // Load tiny face detector model
        await window.faceapi.nets.tinyFaceDetector.loadFromUri('/models')
        setFaceApiLoaded(true)
      } catch {
        console.warn('[FaceProctor] Could not load face-api models — proctoring disabled')
        setStatus('error')
      }
    }
    script.onerror = () => setStatus('error')
    document.head.appendChild(script)

    return () => {
      document.head.removeChild(script)
    }
  }, [enabled])

  // ── Start webcam ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled || !faceApiLoaded) return

    let active = true

    navigator.mediaDevices
      .getUserMedia({ video: { width: 320, height: 240, facingMode: 'user' } })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play()
        }
        setStatus('active')
      })
      .catch(() => {
        setStatus('error')
      })

    return () => {
      active = false
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [enabled, faceApiLoaded])

  // ── Face detection loop (every 15 seconds) ──────────────────────────────────
  const detectFaces = useCallback(async () => {
    if (!videoRef.current || !window.faceapi || status !== 'active') return

    try {
      const detections = await window.faceapi.detectAllFaces(
        videoRef.current,
        new window.faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.5 })
      )

      if (detections.length === 0) {
        onViolation?.('face_not_detected')
        // Log to server
        await fetchWithAuth('/api/proctoring/violation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            type: 'face_not_detected',
            severity: 'warning',
          }),
        })
      } else if (detections.length > 1) {
        onViolation?.('multiple_faces')
        await fetchWithAuth('/api/proctoring/violation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            type: 'multiple_faces',
            severity: 'critical',
          }),
        })
        // Also capture a snapshot as evidence
        captureSnapshot()
      }
    } catch {
      // Detection failure — don't block exam
    }

    // Schedule next detection (15 seconds)
    detectionTimerRef.current = setTimeout(detectFaces, 15_000)
  }, [sessionId, status, onViolation])

  // ── Start detection loop when camera is active ──────────────────────────────
  useEffect(() => {
    if (status !== 'active') return
    detectionTimerRef.current = setTimeout(detectFaces, 5_000) // first check after 5s
    return () => {
      if (detectionTimerRef.current) clearTimeout(detectionTimerRef.current)
    }
  }, [status, detectFaces])

  // ── Snapshot cadence: random 45–90 seconds ───────────────────────────────────
  const captureSnapshot = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || status !== 'active') return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = videoRef.current.videoWidth || 320
    canvas.height = videoRef.current.videoHeight || 240
    ctx.drawImage(videoRef.current, 0, 0)

    const imageData = canvas.toDataURL('image/jpeg', 0.7)

    try {
      await fetchWithAuth('/api/proctoring/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, imageData }),
      })
    } catch {
      // Network failure — don't break exam
    }
  }, [sessionId, status])

  // ── Schedule random snapshots ────────────────────────────────────────────────
  const scheduleSnapshot = useCallback(() => {
    // Random interval 45–90 seconds per spec
    const delay = captureIntervalMs ?? (45_000 + Math.random() * 45_000)
    snapshotTimerRef.current = setTimeout(() => {
      captureSnapshot()
      scheduleSnapshot()
    }, delay)
  }, [captureSnapshot, captureIntervalMs])

  useEffect(() => {
    if (status !== 'active') return
    scheduleSnapshot()
    return () => {
      if (snapshotTimerRef.current) clearTimeout(snapshotTimerRef.current)
    }
  }, [status, scheduleSnapshot])

  if (!enabled) return null

  return (
    <div className="fixed bottom-4 right-4 z-30">
      {/* Hidden video element for processing */}
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className="hidden"
        width={320}
        height={240}
      />
      {/* Hidden canvas for snapshot capture */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Small status indicator */}
      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
        status === 'active'
          ? 'bg-[#141929] border-[#2a3350] text-[#6b7494]'
          : status === 'error'
          ? 'bg-red-500/10 border-red-500/20 text-red-400'
          : 'bg-[#141929] border-[#2a3350] text-[#6b7494]'
      }`}>
        <span className={`w-1.5 h-1.5 rounded-full ${
          status === 'active' ? 'bg-emerald-400 animate-pulse' :
          status === 'error'  ? 'bg-red-400' : 'bg-amber-400 animate-pulse'
        }`} />
        {status === 'active' ? 'AI Proctoring Active' :
         status === 'error'  ? 'Proctoring Error' : 'Loading Proctoring...'}
      </div>
    </div>
  )
}
