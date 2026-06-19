import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { getSignedUrl, uploadToS3, getCDNUrl, S3_KEYS } from '@/lib/s3'
import { z } from 'zod'
import { randomUUID } from 'crypto'

const ALLOWED_TYPES: Record<string, string[]> = {
  question_media: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/mpeg', 'audio/wav', 'video/mp4'],
  proctor_snapshot: ['image/jpeg', 'image/png'],
  answer_script: ['application/pdf'],
  bulk_import: ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
}

const MAX_SIZES: Record<string, number> = {
  question_media: 20 * 1024 * 1024,    // 20MB
  proctor_snapshot: 2 * 1024 * 1024,   // 2MB
  answer_script: 50 * 1024 * 1024,     // 50MB
  bulk_import: 10 * 1024 * 1024,       // 10MB
}

const RequestSchema = z.object({
  type: z.enum(['question_media', 'proctor_snapshot', 'answer_script', 'bulk_import']),
  filename: z.string().min(1).max(255),
  contentType: z.string(),
  size: z.number().int().positive(),
})

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin', 'student'])
    const body = await req.json()
    const parsed = RequestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }

    const { type, filename, contentType, size } = parsed.data

    // Validate content type
    const allowedTypes = ALLOWED_TYPES[type]
    if (!allowedTypes.includes(contentType)) {
      return NextResponse.json(
        { error: `File type ${contentType} not allowed for ${type}. Allowed: ${allowedTypes.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate file size
    const maxSize = MAX_SIZES[type]
    if (size > maxSize) {
      return NextResponse.json(
        { error: `File too large. Maximum size for ${type} is ${Math.round(maxSize / 1024 / 1024)}MB` },
        { status: 400 }
      )
    }

    // Build the S3 key
    const ext = filename.split('.').pop() ?? 'bin'
    const safeId = randomUUID()
    let key: string

    switch (type) {
      case 'question_media':
        key = S3_KEYS.questionMedia(user.orgId, `${safeId}.${ext}`)
        break
      case 'proctor_snapshot':
        key = S3_KEYS.proctorSnapshot(user.orgId, user.sub, Date.now())
        break
      case 'answer_script':
        key = S3_KEYS.answerScript(user.orgId, `${safeId}`)
        break
      case 'bulk_import':
        key = S3_KEYS.bulkImport(user.orgId, `${safeId}.${ext}`)
        break
      default:
        return NextResponse.json({ error: 'Unknown upload type' }, { status: 400 })
    }

    const uploadUrl = await getUploadSignedUrl(key, contentType)

    return NextResponse.json({
      uploadUrl,  // Client uploads directly to this URL via PUT
      key,        // Client sends this key back after upload to associate with resource
      expiresIn: 300,
    })
  } catch (err) {
    console.error('[POST /api/files/upload-url]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
