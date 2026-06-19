import type { Role, ExamStatus, ExamType, QuestionType, Difficulty, ProctorLevel, GradingStatus } from '@prisma/client'

// ─── User ─────────────────────────────────────────────────────────────────────
export interface SafeUser {
  id: string
  fullName: string
  email: string
  role: Role
  organizationId: string
  avatarUrl: string | null
  studentId: string | null
  phone: string | null
  isActive: boolean
  lastLoginAt: Date | null
  createdAt: Date
}

// ─── Exam ─────────────────────────────────────────────────────────────────────
export interface ExamSettings {
  randomizeQuestions: boolean
  randomizeOptions: boolean
  showResultImmediately: boolean
  maxAttempts: number
  allowReview: boolean
  retakeCooldownMinutes: number
  bestAttemptStrategy: 'highest' | 'latest' | 'first'
  resultReleaseMode: 'immediate' | 'manual' | 'scheduled'
  resultReleaseAt: string | null
  maxExtensionMinutes: number
}

export interface ExamSummary {
  id: string
  title: string
  description: string | null
  examType: ExamType
  duration: number
  startTime: Date | null
  endTime: Date | null
  passMark: number
  totalMarks: number
  status: ExamStatus
  proctoringLevel: ProctorLevel
  isPublished: boolean
  settings: ExamSettings
  createdAt: Date
  _count?: { questions: number; sessions: number; enrollments: number }
}

// ─── Question (safe — no correctAnswer for students) ─────────────────────────
export interface QuestionForStudent {
  id: string
  type: QuestionType
  question: string
  options: Array<{ id: string; text: string; imageUrl?: string }> | null
  marks: number
  difficulty: Difficulty
  mediaUrl: string | null
  orderIndex: number
}

export interface QuestionForAdmin extends QuestionForStudent {
  correctAnswer: string | null
  explanation: string | null
  tags: string[]
  bankId: string | null
  examId: string | null
  irtParams: { a?: number; b?: number; c?: number } | null
}

// ─── Session ──────────────────────────────────────────────────────────────────
export interface Violation {
  type: string
  severity: 'warning' | 'critical'
  timestamp: string
  evidenceUrl: string | null
  metadata: Record<string, unknown> | null
}

export interface TimeExtension {
  extraMinutes: number
  reason: string
  grantedBy: string
  grantedAt: string
}

// ─── Live Monitoring ──────────────────────────────────────────────────────────
export interface LiveStudentStatus {
  sessionId: string
  userId: string
  name: string
  studentId: string | null
  answeredCount: number
  tabSwitchCount: number
  violations: Violation[]
  remainingSeconds: number | null
  ipAddress: string | null
  lastHeartbeat: Date
}

// ─── Result ───────────────────────────────────────────────────────────────────
export interface ResultSummary {
  id: string
  score: number
  percentage: number
  grade: string | null
  rank: number | null
  isFlagged: boolean
  gradingStatus: GradingStatus
  resultReleasedAt: Date | null
  exam: {
    id: string
    title: string
    totalMarks: number
    passMark: number
    examType: ExamType
  }
}

// ─── API Responses ────────────────────────────────────────────────────────────
export interface ApiError {
  error: string
  issues?: Record<string, string[]>
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
  pages: number
}
