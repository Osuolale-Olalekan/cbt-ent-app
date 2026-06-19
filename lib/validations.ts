import { z } from 'zod'

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  orgSlug: z.string().optional(),
})

export const RegisterSchema = z.object({
  fullName: z.string().min(2, 'Full name required').max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  studentId: z.string().optional(),
  phone: z.string().optional(),
  organizationId: z.string().cuid(),
})

// ─── Exam ─────────────────────────────────────────────────────────────────────

export const CreateExamSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().optional(),
  examType: z.enum(['standard', 'adaptive', 'practice', 'certification']),
  duration: z.number().int().min(1).max(480),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  passMark: z.number().int().min(0).max(100).default(50),
  totalMarks: z.number().int().min(1),
  proctoringLevel: z.enum(['none', 'basic', 'ai', 'full']).default('none'),
  allowedIps: z.array(z.string()).default([]),
  gradingSchemeId: z.string().cuid().optional(),
  settings: z.object({
    randomizeQuestions: z.boolean().default(true),
    randomizeOptions: z.boolean().default(true),
    showResultImmediately: z.boolean().default(false),
    maxAttempts: z.number().int().min(1).default(1),
    allowReview: z.boolean().default(true),
    retakeCooldownMinutes: z.number().int().default(0),
    bestAttemptStrategy: z.enum(['highest', 'latest', 'first']).default('highest'),
    resultReleaseMode: z.enum(['immediate', 'manual', 'scheduled']).default('immediate'),
    resultReleaseAt: z.string().datetime().nullable().optional(),
    maxExtensionMinutes: z.number().int().default(60),
  }).default({}),
})

export const UpdateExamSchema = CreateExamSchema.partial()

export const RescheduleExamSchema = z.object({
  newStartTime: z.string().datetime(),
  newEndTime: z.string().datetime(),
  reason: z.string().min(5, 'Reason is required').max(500),
})

// ─── Questions ────────────────────────────────────────────────────────────────

export const CreateQuestionSchema = z.object({
  bankId: z.string().cuid().optional(),
  examId: z.string().cuid().optional(),
  type: z.enum(['mcq', 'multi_select', 'theory', 'fill_blank', 'true_false', 'matching', 'image_based', 'audio']),
  question: z.string().min(3),
  options: z.array(z.object({
    id: z.string(),
    text: z.string(),
    imageUrl: z.string().url().optional(),
  })).optional(),
  correctAnswer: z.string().optional(),
  explanation: z.string().optional(),
  marks: z.number().int().min(0).default(1),
  difficulty: z.enum(['easy', 'medium', 'hard', 'expert']).default('medium'),
  irtParams: z.object({
    a: z.number().optional(), // discrimination
    b: z.number().optional(), // difficulty
    c: z.number().optional(), // guessing
  }).optional(),
  mediaUrl: z.string().url().optional(),
  tags: z.array(z.string()).default([]),
  orderIndex: z.number().int().default(0),
})

// ─── Exam Session ─────────────────────────────────────────────────────────────

export const StartSessionSchema = z.object({
  examId: z.string().min(1),
  deviceFingerprint: z.string().optional(),
  userAgent: z.string().optional(),
})

export const SaveAnswerSchema = z.object({
  sessionId: z.string().cuid(),
  questionId: z.string().cuid(),
  answer: z.string(),
})

export const SubmitExamSchema = z.object({
  sessionId: z.string().cuid(),
})

export const ExtendTimeSchema = z.object({
  extraMinutes: z.number().int().min(1).max(120),
  reason: z.string().min(3).max(500),
})

// ─── Violations ───────────────────────────────────────────────────────────────

export const ViolationSchema = z.object({
  sessionId: z.string().cuid(),
  type: z.enum([
    'tab_switch',
    'fullscreen_exit',
    'face_not_detected',
    'multiple_faces',
    'devtools_opened',
    'attempted_browser_close',
    'ip_change',
    'disconnect',
  ]),
  severity: z.enum(['warning', 'critical']),
  evidenceUrl: z.string().url().optional(),
  metadata: z.record(z.unknown()).optional(),
})

// ─── Users ────────────────────────────────────────────────────────────────────

export const CreateUserSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'examiner', 'invigilator', 'student']),
  studentId: z.string().optional(),
  phone: z.string().optional(),
  avatarUrl: z.string().url().optional(),
})

export const UpdateUserSchema = CreateUserSchema.partial().omit({ password: true })

// ─── Grading ──────────────────────────────────────────────────────────────────

export const ManualGradeSchema = z.object({
  answerId: z.string().cuid(),
  marksAwarded: z.number().int().min(0),
  feedback: z.string().optional(),
})

// ─── Results ──────────────────────────────────────────────────────────────────

export const ReleaseResultsSchema = z.object({
  releaseAt: z.string().datetime().optional(),
})

export type LoginInput = z.infer<typeof LoginSchema>
export type RegisterInput = z.infer<typeof RegisterSchema>
export type CreateExamInput = z.infer<typeof CreateExamSchema>
export type CreateQuestionInput = z.infer<typeof CreateQuestionSchema>
export type SaveAnswerInput = z.infer<typeof SaveAnswerSchema>
export type ViolationInput = z.infer<typeof ViolationSchema>
export type StartSessionInput = z.infer<typeof StartSessionSchema>
export type ExtendTimeInput = z.infer<typeof ExtendTimeSchema>
export type ManualGradeInput = z.infer<typeof ManualGradeSchema>
