/**
 * Type-safe Prisma enum helpers
 * Avoids "as any" when assigning string values to Prisma enum fields
 */
import type { Plan, Role, SubmitTrigger, GradingStatus } from '@prisma/client'

export function toPlan(val: string): Plan {
  const valid: Plan[] = ['free', 'starter', 'professional', 'enterprise']
  if (valid.includes(val as Plan)) return val as Plan
  return 'free'
}

export function toRole(val: string): Role {
  const valid: Role[] = ['super_admin', 'admin', 'examiner', 'invigilator', 'student']
  if (valid.includes(val as Role)) return val as Role
  return 'student'
}

export function toSubmitTrigger(val: string): SubmitTrigger {
  const valid: SubmitTrigger[] = ['manual', 'timeout', 'force_admin', 'tab_limit', 'disconnect']
  if (valid.includes(val as SubmitTrigger)) return val as SubmitTrigger
  return 'manual'
}
