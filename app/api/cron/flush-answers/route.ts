import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAnswersFromRedis } from '@/lib/redis'

function isAuthorized(req: NextRequest) {
  return req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Get all active sessions
  const activeSessions = await prisma.examSession.findMany({
    where: { isSubmitted: false },
    select: { id: true, userId: true },
  })

  let totalFlushed = 0

  for (const session of activeSessions) {
    const answers = await getAnswersFromRedis(session.id)
    const entries = Object.entries(answers)
    if (entries.length === 0) continue

    await prisma.$transaction(
      entries.map(([questionId, answer]) =>
        prisma.answer.upsert({
          where:  { sessionId_questionId: { sessionId: session.id, questionId } },
          create: { sessionId: session.id, questionId, userId: session.userId, answer },
          update: { answer },
        })
      )
    )

    totalFlushed += entries.length
  }

  console.log(`[cron/flush-answers] Flushed ${totalFlushed} answers across ${activeSessions.length} sessions`)
  return NextResponse.json({ sessions: activeSessions.length, flushed: totalFlushed })
}