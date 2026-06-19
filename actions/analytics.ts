'use server'

import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

/**
 * Server Actions for analytics
 * Called on a daily schedule (via cron or triggered on dashboard load)
 */

// Write a daily analytics snapshot for an org
export async function writeAnalyticsSnapshot(orgId: string): Promise<void> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const [
    totalStudents,
    totalExams,
    totalSessions,
    resultStats,
    violationStats,
    activeExams,
  ] = await Promise.all([
    prisma.user.count({ where: { organizationId: orgId, role: 'student', isActive: true } }),
    prisma.exam.count({ where: { organizationId: orgId } }),
    prisma.examSession.count({ where: { exam: { organizationId: orgId }, isSubmitted: true } }),
    prisma.result.aggregate({
      where: { exam: { organizationId: orgId }, isVoided: false },
      _avg: { percentage: true },
      _count: true,
    }),
    prisma.examSession.aggregate({
      where: { exam: { organizationId: orgId } },
      _sum: { tabSwitchCount: true },
    }),
    prisma.exam.count({ where: { organizationId: orgId, status: 'active' } }),
  ])

  const data = {
    totalStudents,
    totalExams,
    totalSessions,
    avgScore: Math.round(resultStats._avg.percentage ?? 0),
    totalResults: resultStats._count,
    totalTabSwitches: violationStats._sum.tabSwitchCount ?? 0,
    activeExams,
    capturedAt: new Date().toISOString(),
  }

  await prisma.analyticsSnapshot.upsert({
    where: { organizationId_date: { organizationId: orgId, date: today } },
    create: { organizationId: orgId, date: today, data },
    update: { data },
  })
}

// Fetch the last N daily snapshots for trend charts
export async function getAnalyticsTrend(
  orgId: string,
  days = 30
): Promise<Array<{ date: string; data: Record<string, unknown> }>> {
  const since = new Date()
  since.setDate(since.getDate() - days)

  const snapshots = await prisma.analyticsSnapshot.findMany({
    where: { organizationId: orgId, date: { gte: since } },
    orderBy: { date: 'asc' },
    select: { date: true, data: true },
  })

  return snapshots.map((s) => ({
    date: s.date.toISOString().split('T')[0],
    data: s.data as Record<string, unknown>,
  }))
}
