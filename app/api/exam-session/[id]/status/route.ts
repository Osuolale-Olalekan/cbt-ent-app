import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { getSessionEndTime } from '@/lib/redis'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(['student'])
    const { id } = await params

    const session = await prisma.examSession.findUnique({
      where: { id },
      select: {
        userId:  true,
        isSubmitted: true,
        examId:  true,
        exam:    { select: { duration: true } },
      },
    })

    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    if (session.userId !== user.sub) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    // Always tell the client if already submitted
    if (session.isSubmitted) {
      return NextResponse.json({ submitted: true, remainingSeconds: 0 })
    }

    const endTime = await getSessionEndTime(id)
    const remainingSeconds = endTime
      ? Math.max(0, Math.floor((endTime - Date.now()) / 1000))
      : session.exam.duration * 60

    return NextResponse.json({
      submitted:        false,
      remainingSeconds,
      endTimestamp:     endTime,
    })
  } catch (err) {
    console.error('[GET /api/exam-session/[id]/status]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
