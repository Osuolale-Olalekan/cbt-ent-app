import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { redis } from '@/lib/redis'

function isAuthorized(req: NextRequest) {
  return req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const activeSessions = await prisma.examSession.findMany({
    where: { isSubmitted: false },
    select: {
      id: true,
      userId: true,
      examId: true,
      exam: { select: { endTime: true } },
    },
  })

  let autoSubmitted = 0

  for (const session of activeSessions) {
    let shouldSubmit = false

    const endTimeStr = await redis.get(`session:${session.id}:timer`)
    if (endTimeStr) {
      if (Date.now() > parseInt(endTimeStr, 10)) shouldSubmit = true
    } else if (session.exam.endTime && new Date() > session.exam.endTime) {
      shouldSubmit = true
    }

    if (!shouldSubmit) continue

    try {
      await prisma.examSession.update({
        where: { id: session.id },
        data:  { isSubmitted: true, endTime: new Date(), submitTrigger: 'timeout' },
      })

      // Inline grade — no worker needed
      const { gradeExamSession, computeRankings } = await import('@/lib/grading')
      await gradeExamSession(session.id)
      await computeRankings(session.examId)

      autoSubmitted++
      console.log(`[cron/auto-submit] Auto-submitted session ${session.id}`)
    } catch (err) {
      console.error(`[cron/auto-submit] Failed for session ${session.id}:`, err)
    }
  }

  return NextResponse.json({ checked: activeSessions.length, autoSubmitted })
}