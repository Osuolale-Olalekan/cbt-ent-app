// lib/queue.ts
// BullMQ removed — Vercel cron routes handle everything now.
// Stubs kept so existing imports across the codebase don't break.
// enqueueNotification is the one exception — it calls /api/cron/notify directly.

export const QUEUES = {
  GRADE_EXAM:         'grade_exam',
  FLUSH_ANSWERS:      'flush_answers',
  PDF_GENERATION:     'pdf_generation',
  NOTIFICATION:       'notification',
  AUTO_SUBMIT_CRON:   'auto_submit_cron',
  ANALYTICS_SNAPSHOT: 'analytics_snapshot',
} as const

// ─── Job Payload Types (kept for type-safety across the codebase) ──────────────

export interface GradeExamJob {
  sessionId: string
  trigger: 'manual' | 'timeout' | 'force_admin' | 'tab_limit' | 'disconnect'
}

export interface FlushAnswersJob {
  sessionId: string
  userId: string
}

export interface PDFGenerationJob {
  type: 'result_slip' | 'certificate' | 'answer_script' | 'bulk_export'
  resultId?: string
  examId?: string
  organizationId: string
}

export interface NotificationJob {
  type:
    | 'exam_scheduled'
    | 'exam_rescheduled'
    | 'result_released'
    | 'exam_cancelled'
    | 'subscription_expiring'
    | 'payment_failed'
    | 'theory_graded'
  userId?: string
  userIds?: string[]
  examId?: string
  organizationId: string
  metadata?: Record<string, unknown>
}

export interface AutoSubmitCronJob {
  timestamp: number
}

// ─── No-ops ────────────────────────────────────────────────────────────────────
// flush, grade, and PDF are handled by Vercel cron routes on a schedule.

export async function enqueueFlushAnswers(
  _sessionId: string,
  _userId: string
): Promise<void> {}

export async function enqueueGradeExam(
  _sessionId: string,
  _trigger?: GradeExamJob['trigger']
): Promise<void> {}

export async function enqueuePDFGeneration(
  _payload: PDFGenerationJob
): Promise<void> {}

// ─── Active: notify route ──────────────────────────────────────────────────────
// Notifications are sent by POSTing to /api/cron/notify directly.
// This keeps the same call signature everywhere in the codebase.

export async function enqueueNotification(
  payload: NotificationJob
): Promise<void> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL
  if (!baseUrl) {
    console.warn('[queue] NEXT_PUBLIC_APP_URL not set — skipping notification')
    return
  }

  await fetch(`${baseUrl}/api/cron/notify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.CRON_SECRET}`,
    },
    body: JSON.stringify(payload),
  }).catch((err) => {
    console.error('[queue] enqueueNotification failed:', err)
  })
}