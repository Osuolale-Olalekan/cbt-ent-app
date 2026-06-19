import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { getSignedUrl, uploadToS3, getCDNUrl, S3_KEYS } from '@/lib/s3'
import { z } from 'zod'

const SnapshotSchema = z.object({
  sessionId: z.string().cuid(),
  imageData: z.string(), // base64 JPEG from webcam
})

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['student'])
    const body = await req.json()
    const parsed = SnapshotSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { sessionId, imageData } = parsed.data

    // Verify session belongs to user
    const session = await prisma.examSession.findUnique({
      where: { id: sessionId },
      select: {
        userId: true,
        isSubmitted: true,
        exam: { select: { organizationId: true, proctoringLevel: true } },
      },
    })

    if (!session || session.userId !== user.sub) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    if (session.isSubmitted) {
      return NextResponse.json({ success: true }) // ignore snapshots after submit
    }

    if (session.exam.proctoringLevel === 'none') {
      return NextResponse.json({ success: true }) // proctoring not enabled
    }

    // Strip base64 prefix and decode
    const base64Data = imageData.replace(/^data:image\/\w+;base64,/, '')
    const buffer = Buffer.from(base64Data, 'base64')

    if (buffer.length > 2 * 1024 * 1024) {
      return NextResponse.json({ error: 'Snapshot too large (max 2MB)' }, { status: 400 })
    }

    // Upload to private S3 bucket (90-day TTL via S3 lifecycle rule)
    const key = S3_KEYS.proctorSnapshot(
      session.exam.organizationId,
      sessionId,
      Date.now()
    )

    await uploadToS3(key, buffer, 'image/jpeg')

    // Append to session's proctor_snapshots array
    await prisma.examSession.update({
      where: { id: sessionId },
      data: {
        proctorSnapshots: { push: key },
      },
    })

    return NextResponse.json({ saved: true, key })
  } catch (err) {
    console.error('[POST /api/proctoring/snapshot]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
