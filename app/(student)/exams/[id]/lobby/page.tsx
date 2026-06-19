'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { getDeviceType } from '@/lib/device'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface Check {
  id: string
  label: string
  detail: string
  status: 'pending' | 'running' | 'pass' | 'fail'
  error?: string
}

const INITIAL_CHECKS: Check[] = [
  { id: 'device',      label: 'Device Compatibility',  detail: 'Verifying desktop browser required',  status: 'pending' },
  { id: 'fullscreen',  label: 'Fullscreen Capability', detail: 'Checking display mode support',        status: 'pending' },
  { id: 'camera',      label: 'Camera Access',         detail: 'Requesting webcam permissions',        status: 'pending' },
  { id: 'browser',     label: 'Browser Support',       detail: 'Validating browser compatibility',     status: 'pending' },
  { id: 'network',     label: 'Network Connection',    detail: 'Measuring server latency',             status: 'pending' },
  { id: 'fingerprint', label: 'Device Fingerprint',    detail: 'Generating security signature',        status: 'pending' },
]

// Session storage key — exam page reads from here
const SESSION_KEY = (sessionId: string) => `examcore_session_${sessionId}`

export default function ExamLobbyPage() {
  const router = useRouter()
  const params = useParams()
  const examId = params.id as string

  const [checks, setChecks] = useState<Check[]>(INITIAL_CHECKS)
  const [allPassed, setAllPassed] = useState(false)
  const [proceedLoading, setProceedLoading] = useState(false)
  const [examInfo, setExamInfo] = useState<{ title: string; duration: number; proctoringLevel: string } | null>(null)
  const [deviceFingerprint, setDeviceFingerprint] = useState('')

  const updateCheck = (id: string, update: Partial<Check>) =>
    setChecks((prev) => prev.map((c) => (c.id === id ? { ...c, ...update } : c)))

  // Fetch exam metadata on mount
  useEffect(() => {
    fetchWithAuth(`/api/exams/${examId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.exam) {
          setExamInfo({
            title: d.exam.title,
            duration: d.exam.duration,
            proctoringLevel: d.exam.proctoringLevel,
          })
        }
      })
      .catch(() => {})
  }, [examId])

  // Generate canvas fingerprint once on mount
  useEffect(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#4f7cff'
      ctx.fillRect(0, 0, 200, 50)
      ctx.fillStyle = '#fff'
      ctx.font = '18px Arial'
      ctx.fillText(`examcore-${navigator.userAgent.slice(0, 20)}`, 10, 30)
    }
    setDeviceFingerprint(btoa(canvas.toDataURL().slice(-60)))
  }, [])

  // Run system checks sequentially
  useEffect(() => {
    const runChecks = async () => {
      // 1. Device — must be first gate
      updateCheck('device', { status: 'running' })
      await new Promise((r) => setTimeout(r, 400))
      const device = getDeviceType()
      if (device === 'mobile') {
        updateCheck('device', { status: 'fail', error: 'Exams must be taken on a desktop or laptop. Mobile phones are not supported.' })
        return
      }
      updateCheck('device', { status: 'pass', detail: `${device} detected` })

      // 2. Fullscreen
      updateCheck('fullscreen', { status: 'running' })
      await new Promise((r) => setTimeout(r, 300))
      if (!document.fullscreenEnabled) {
        updateCheck('fullscreen', { status: 'fail', error: 'Fullscreen is not supported. Use Chrome, Firefox, or Edge.' })
        return
      }
      updateCheck('fullscreen', { status: 'pass', detail: 'Fullscreen available' })

      // 3. Camera
      updateCheck('camera', { status: 'running' })
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true })
        stream.getTracks().forEach((t) => t.stop())
        updateCheck('camera', { status: 'pass', detail: 'Camera access granted' })
      } catch {
        updateCheck('camera', { status: 'fail', error: 'Camera access denied. Please allow camera and reload.' })
        return
      }

      // 4. Browser
      updateCheck('browser', { status: 'running' })
      await new Promise((r) => setTimeout(r, 200))
      const ua = navigator.userAgent
      if (ua.includes('MSIE') || ua.includes('Trident')) {
        updateCheck('browser', { status: 'fail', error: 'Internet Explorer is not supported.' })
        return
      }
      updateCheck('browser', { status: 'pass', detail: 'Modern browser confirmed' })

      // 5. Network
      updateCheck('network', { status: 'running' })
      const t0 = Date.now()
      try {
        await fetchWithAuth('/api/auth/refresh', { method: 'POST' })
        const ms = Date.now() - t0
        if (ms > 5000) {
          updateCheck('network', { status: 'fail', error: `Connection too slow (${ms}ms). Check your internet.` })
          return
        }
        updateCheck('network', { status: 'pass', detail: `Connected · ${ms}ms` })
      } catch {
        updateCheck('network', { status: 'fail', error: 'No network connection detected.' })
        return
      }

      // 6. Device fingerprint (canvas)
      updateCheck('fingerprint', { status: 'running' })
      await new Promise((r) => setTimeout(r, 400))
      updateCheck('fingerprint', { status: 'pass', detail: 'Security signature generated' })

      setAllPassed(true)
    }

    const t = setTimeout(runChecks, 600)
    return () => clearTimeout(t)
  }, [])

  const handleBeginExam = async () => {
    setProceedLoading(true)
    try {
      const res = await fetchWithAuth('/api/exam-session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examId, deviceFingerprint, userAgent: navigator.userAgent }),
      })

      const data = await res.json()

      if (!res.ok) {
        alert(data.error ?? 'Failed to start exam session')
        return
      }

      // FIX #1: Store full session data in sessionStorage so the exam page can read it
      // This is the critical data bridge between lobby → exam interface
      if (data.questions) {
        const sessionPayload = {
          sessionId:       data.sessionId,
          examTitle:       data.examTitle,
          questions:       data.questions,
          totalMarks:      data.totalMarks,
          proctoringLevel: data.proctoringLevel,
          settings:        data.settings,
          endTimestamp:    data.endTimestamp,
        }
        sessionStorage.setItem(SESSION_KEY(data.sessionId), JSON.stringify(sessionPayload))
      }

      // Navigate to exam interface — pass sessionId and remaining time in URL
      router.push(`/exams/${examId}?session=${data.sessionId}&t=${data.remainingSeconds}`)
    } catch {
      alert('Network error. Please check your connection and try again.')
    } finally {
      setProceedLoading(false)
    }
  }

  const anyFailed = checks.some((c) => c.status === 'fail')

  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                <path d="M9 12l2 2 4-4"/>
                <path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z"/>
              </svg>
            </div>
            <p className="text-lg font-bold text-[#e8eaf0]">ExamCore</p>
          </div>
          {examInfo && (
            <div className="bg-[#141929] border border-[#2a3350] rounded-xl px-5 py-3 mb-4">
              <p className="text-base font-semibold text-[#e8eaf0]">{examInfo.title}</p>
              <p className="text-xs text-[#6b7494] mt-0.5">Duration: {examInfo.duration} minutes</p>
            </div>
          )}
          <h2 className="text-xl font-bold text-[#e8eaf0] mb-1">System Requirements Check</h2>
          <p className="text-sm text-[#6b7494]">All checks must pass before the exam begins</p>
        </div>

        {/* Checks */}
        <div className="space-y-2 mb-6">
          {checks.map((check) => (
            <div
              key={check.id}
              className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${
                check.status === 'pass' ? 'bg-emerald-500/5 border-emerald-500/20'
                : check.status === 'fail' ? 'bg-red-500/5 border-red-500/20'
                : 'bg-[#141929] border-[#2a3350]'
              }`}
            >
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                check.status === 'pass'    ? 'bg-emerald-500/20'
                : check.status === 'fail'    ? 'bg-red-500/20'
                : check.status === 'running' ? 'bg-blue-500/20' : 'bg-[#1e2640]'
              }`}>
                {check.status === 'pass' && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22d3a0" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                )}
                {check.status === 'fail' && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
                )}
                {check.status === 'running' && (
                  <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                )}
                {check.status === 'pending' && (
                  <div className="w-2 h-2 bg-[#6b7494] rounded-full" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#e8eaf0]">{check.label}</p>
                <p className="text-xs text-[#6b7494] truncate">{check.error ?? check.detail}</p>
              </div>

              {check.status === 'pass' && (
                <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">Ready</span>
              )}
              {check.status === 'fail' && (
                <span className="text-xs font-semibold text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">Failed</span>
              )}
            </div>
          ))}
        </div>

        {/* Proctoring notice */}
        <div className="flex items-start gap-3 p-4 bg-[#141929] border border-[#2a3350] rounded-xl mb-6 text-xs text-[#6b7494]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#4f7cff" strokeWidth="2" className="flex-shrink-0 mt-0.5">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
          <span>
            This exam is proctored. Webcam monitoring, tab-switch detection, and keyboard blocking are active.
            All violations are logged and reviewed.
          </span>
        </div>

        {anyFailed && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl mb-4 text-xs text-red-400 text-center">
            One or more checks failed. Please resolve the issues above and{' '}
            <button onClick={() => window.location.reload()} className="underline font-semibold">reload the page</button>
            {' '}to try again.
          </div>
        )}

        <button
          onClick={handleBeginExam}
          disabled={!allPassed || proceedLoading}
          className={`w-full py-3.5 rounded-xl text-base font-semibold transition-all flex items-center justify-center gap-2 ${
            allPassed && !proceedLoading
              ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
              : 'bg-[#1e2640] text-[#6b7494] cursor-not-allowed'
          }`}
        >
          {proceedLoading && <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
          {allPassed ? (proceedLoading ? 'Starting exam...' : 'Begin Exam →') : 'Completing checks...'}
        </button>

        <div className="text-center mt-4">
          <button onClick={() => router.back()} className="text-xs text-[#6b7494] hover:text-[#9aa3c0] transition-colors">
            ← Go back
          </button>
        </div>
      </div>
    </div>
  )
}
