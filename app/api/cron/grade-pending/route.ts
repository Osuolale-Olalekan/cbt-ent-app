import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

function isAuthorized(req: NextRequest) {
  return req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Sessions submitted but not yet graded (no result row yet)
  const ungraded = await prisma.examSession.findMany({
    where: {
      isSubmitted: true,
      result: null,
    },
    select: { id: true, examId: true },
  })

  let graded = 0

  for (const session of ungraded) {
    try {
      const { gradeExamSession, computeRankings } = await import('@/lib/grading')
      await gradeExamSession(session.id)
      await computeRankings(session.examId)
      graded++
    } catch (err) {
      console.error(`[cron/grade-pending] Failed for session ${session.id}:`, err)
    }
  }

  return NextResponse.json({ ungraded: ungraded.length, graded })
}