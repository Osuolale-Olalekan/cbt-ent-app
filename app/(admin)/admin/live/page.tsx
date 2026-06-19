'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Badge, ProgressBar, Modal, Input, Button } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

interface LiveStudent {
  sessionId: string
  userId: string
  name: string
  studentId: string | null
  answeredCount: number
  tabSwitchCount: number
  violations: Array<{ type: string; severity: string; timestamp: string }>
  remainingSeconds: number | null
  ipAddress: string | null
  lastHeartbeat: string
}

function formatTime(s: number): string {
  const m   = Math.floor(s / 60)
  const sec = s % 60
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

// Inner component that uses useSearchParams (must be inside Suspense)
function LiveMonitorContent() {
  const searchParams = useSearchParams()
  const examId = searchParams.get('examId')

  const [students, setStudents]   = useState<LiveStudent[]>([])
  const [connected, setConnected] = useState(false)
  const [extendModal, setExtendModal] = useState<{ open: boolean; sessionId: string; name: string }>({
    open: false, sessionId: '', name: '',
  })
  const [extendMinutes, setExtendMinutes] = useState('10')
  const [extendReason,  setExtendReason]  = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!examId) return

    const es = new EventSource(`/api/admin/live/${examId}`)
    setConnected(false)

    es.onopen   = () => setConnected(true)
    es.onerror  = () => setConnected(false)
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'sessions_update') setStudents(data.sessions)
      } catch { /* ignore */ }
    }

    return () => { es.close(); setConnected(false) }
  }, [examId])

  const forceSubmit = async (sessionId: string) => {
    if (!confirm('Force submit this student\'s exam? This cannot be undone.')) return
    await fetchWithAuth(`/api/admin/force-submit/${sessionId}`, { method: 'POST' })
  }

  const handleExtendTime = async () => {
    if (!extendReason.trim()) { alert('Reason is required'); return }
    setLoading(true)
    try {
      const res = await fetchWithAuth(`/api/exam-session/${extendModal.sessionId}/extend`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ extraMinutes: parseInt(extendMinutes, 10), reason: extendReason }),
      })
      if (res.ok) {
        setExtendModal({ open: false, sessionId: '', name: '' })
        setExtendMinutes('10')
        setExtendReason('')
      } else {
        const d = await res.json()
        alert(d.error ?? 'Failed to extend time')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!examId ? (
        <div className="text-center py-20 text-[#6b7494]">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="mx-auto mb-4 opacity-30">
            <circle cx="12" cy="12" r="2"/>
            <path d="M16.24 7.76a6 6 0 0 1 0 8.49"/>
            <path d="M7.76 7.76a6 6 0 0 0 0 8.49"/>
            <path d="M20.07 4.93a10 10 0 0 1 0 14.14"/>
            <path d="M3.93 4.93a10 10 0 0 0 0 14.14"/>
          </svg>
          <p className="text-sm">No exam selected.</p>
          <p className="text-xs mt-1">
            Go to <a href="/admin/exams" className="text-blue-400">Exams</a> and click{' '}
            <strong>Live</strong> on an active exam.
          </p>
        </div>
      ) : (
        <>
          {/* Status bar */}
          <div className="flex items-center gap-3 mb-5 flex-wrap">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-emerald-400 animate-pulse-dot' : 'bg-red-400'}`} />
              <span className="text-sm text-[#9aa3c0]">
                {connected ? 'Connected — live updates every 5s' : 'Reconnecting...'}
              </span>
            </div>
            <span className="text-[#6b7494]">·</span>
            <span className="text-sm text-[#9aa3c0]">
              {students.length} active student{students.length !== 1 ? 's' : ''}
            </span>
            <div className="ml-auto">
              <button
                onClick={() => {
                  if (confirm('Force submit ALL active students? This cannot be undone.')) {
                    students.forEach((s) => forceSubmit(s.sessionId))
                  }
                }}
                className="px-3 py-1.5 bg-red-500/10 text-red-400 border border-red-500/20 text-xs font-medium rounded-lg hover:bg-red-500/20 transition-colors"
              >
                Force Submit All
              </button>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            {[
              {
                label: 'Active',
                value: students.filter((s) => !s.violations.some((v) => v.severity === 'critical')).length,
                color: 'text-emerald-400',
              },
              {
                label: 'Flagged',
                value: students.filter((s) => s.violations.some((v) => v.severity === 'critical')).length,
                color: 'text-red-400',
              },
              {
                label: 'Tab Switches',
                value: students.reduce((sum, s) => sum + s.tabSwitchCount, 0),
                color: 'text-amber-400',
              },
              {
                label: 'Avg Progress',
                value: students.length > 0
                  ? `${Math.round(students.reduce((sum, s) => sum + s.answeredCount, 0) / students.length)}q`
                  : '0q',
                color: 'text-blue-400',
              },
            ].map((s) => (
              <div key={s.label} className="bg-[#141929] border border-[#2a3350] rounded-xl p-4">
                <p className="text-xs text-[#6b7494] uppercase tracking-wider mb-1">{s.label}</p>
                <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Student cards */}
          <div className="space-y-2 mb-6">
            {students.length === 0 ? (
              <div className="text-center py-12 text-sm text-[#6b7494]">
                Waiting for students to join...
              </div>
            ) : (
              students.map((s) => {
                const isFlagged = s.violations.some((v) => v.severity === 'critical')
                return (
                  <div
                    key={s.sessionId}
                    className={`flex items-center gap-3 p-4 rounded-xl border flex-wrap transition-colors ${
                      isFlagged
                        ? 'bg-red-500/5 border-red-500/20'
                        : 'bg-[#141929] border-[#2a3350]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                      {s.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-sm font-semibold text-[#e8eaf0]">{s.name}</span>
                        {s.studentId && (
                          <span className="text-[10px] text-[#6b7494] font-mono">{s.studentId}</span>
                        )}
                        {isFlagged && <Badge variant="red">⚠ Critical violation</Badge>}
                        {s.tabSwitchCount > 0 && (
                          <Badge variant="amber">
                            {s.tabSwitchCount} tab switch{s.tabSwitchCount !== 1 ? 'es' : ''}
                          </Badge>
                        )}
                        {s.remainingSeconds !== null && s.remainingSeconds < 300 && (
                          <Badge variant="amber">⏱ Low time</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 max-w-[200px]">
                          <ProgressBar value={s.answeredCount} max={25} color="#4f7cff" />
                        </div>
                        <span className="text-xs text-[#6b7494]">{s.answeredCount}/25 answered</span>
                        {s.remainingSeconds !== null && (
                          <span
                            className={`text-xs font-mono ${
                              s.remainingSeconds < 300 ? 'text-amber-400' : 'text-[#6b7494]'
                            }`}
                          >
                            {formatTime(s.remainingSeconds)}
                          </span>
                        )}
                        {s.ipAddress && (
                          <span className="text-[10px] text-[#6b7494] hidden md:inline">
                            {s.ipAddress}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 flex-shrink-0 flex-wrap">
                      <button
                        onClick={() =>
                          setExtendModal({ open: true, sessionId: s.sessionId, name: s.name })
                        }
                        className="px-2.5 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-xs rounded-lg hover:bg-[#252d4a] transition-colors"
                      >
                        +Time
                      </button>
                      <button
                        onClick={() => forceSubmit(s.sessionId)}
                        className="px-2.5 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-lg hover:bg-red-500/20 transition-colors"
                      >
                        Force Submit
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Violation stream */}
          <Card>
            <CardHeader title="Violation Stream" />
            <div className="p-5">
              {students
                .flatMap((s) =>
                  s.violations.map((v, i) => ({
                    ...v,
                    studentName: s.name,
                    key: `${s.sessionId}-${i}`,
                  }))
                )
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .slice(0, 20)
                .map((v) => (
                  <div
                    key={v.key}
                    className="flex items-center gap-3 py-2.5 border-b border-[#2a3350] last:border-0"
                  >
                    <span
                      className={`w-2 h-2 rounded-full flex-shrink-0 ${
                        v.severity === 'critical' ? 'bg-red-400' : 'bg-amber-400'
                      }`}
                    />
                    <div className="flex-1">
                      <span className="text-xs font-semibold text-[#e8eaf0]">{v.studentName}</span>
                      <span className="text-xs text-[#6b7494] ml-2">
                        — {v.type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#6b7494]">
                      {new Date(v.timestamp).toLocaleTimeString()}
                    </span>
                    <Badge variant={v.severity === 'critical' ? 'red' : 'amber'}>
                      {v.severity}
                    </Badge>
                  </div>
                ))}
              {students.flatMap((s) => s.violations).length === 0 && (
                <p className="text-sm text-[#6b7494] text-center py-4">No violations recorded</p>
              )}
            </div>
          </Card>
        </>
      )}

      {/* Extend time modal */}
      <Modal
        open={extendModal.open}
        onClose={() => setExtendModal({ open: false, sessionId: '', name: '' })}
        title={`Extend Time — ${extendModal.name}`}
      >
        <div className="space-y-4">
          <Input
            label="Extra Minutes"
            type="number"
            value={extendMinutes}
            onChange={(e) => setExtendMinutes(e.target.value)}
            min="1"
            max="120"
          />
          <Input
            label="Reason (required)"
            value={extendReason}
            onChange={(e) => setExtendReason(e.target.value)}
            placeholder="e.g. Technical disruption, accessibility accommodation"
          />
          <div className="flex gap-3 justify-end">
            <Button
              variant="ghost"
              onClick={() => setExtendModal({ open: false, sessionId: '', name: '' })}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={handleExtendTime} loading={loading}>
              Grant Extension
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

// Default export wraps in Suspense (required by Next.js 15 for useSearchParams)
export default function AdminLivePage() {
  return (
    <AdminShell title="Live Monitoring">
      <Suspense fallback={
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }>
        <LiveMonitorContent />
      </Suspense>
    </AdminShell>
  )
}
