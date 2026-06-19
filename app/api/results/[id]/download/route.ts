import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'

// NOTE: Full PDF generation uses Puppeteer or @react-pdf/renderer
// This stub returns JSON data that a Puppeteer job would render into a PDF
// Wire up to BullMQ PDF generation job for production

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(['student', 'admin', 'examiner', 'super_admin'])
    const { searchParams } = new URL(req.url)
    const format = searchParams.get('format') ?? 'pdf'

    const { id } = await params
    const result = await prisma.result.findUnique({

      where: { id },
      include: {
        exam: { select: { title: true, totalMarks: true, passMark: true, organizationId: true } },
        user: { select: { fullName: true, email: true, studentId: true } },
        certificate: { select: { verifyToken: true } },
      },
    })

    if (!result) return NextResponse.json({ error: 'Result not found' }, { status: 404 })

    // Students can only download their own results
    if (user.role === 'student' && result.userId !== user.sub) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Org isolation for admins
    if (!['student', 'super_admin'].includes(user.role) && result.exam.organizationId !== user.orgId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (format === 'certificate') {
      if (result.exam.passMark > result.percentage) {
        return NextResponse.json({ error: 'Certificate only available for passing results' }, { status: 400 })
      }
      if (!result.certificate) {
        return NextResponse.json({ error: 'Certificate not yet generated' }, { status: 404 })
      }

      // Return certificate data (production: serve pre-signed S3 URL)
      return NextResponse.json({
        type: 'certificate',
        data: {
          studentName:  result.user.fullName,
          examTitle:    result.exam.title,
          grade:        result.grade,
          percentage:   result.percentage,
          issuedAt:     new Date().toISOString(),
          verifyUrl:    `${process.env.NEXT_PUBLIC_APP_URL}/verify/${result.certificate.verifyToken}`,
          // In production: return pre-signed S3 URL
          // pdfUrl: await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: result.resultPdfUrl }), { expiresIn: 3600 })
        },
      })
    }

    // PDF result slip data
    return NextResponse.json({
      type: 'result_slip',
      data: {
        studentName:  result.user.fullName,
        studentId:    result.user.studentId,
        email:        result.user.email,
        examTitle:    result.exam.title,
        score:        result.score,
        totalMarks:   result.exam.totalMarks,
        percentage:   result.percentage,
        grade:        result.grade,
        rank:         result.rank,
        passed:       result.percentage >= result.exam.passMark,
        gradingStatus: result.gradingStatus,
        generatedAt:  new Date().toISOString(),
      },
    })
  } catch (err) {
    console.error('[GET /api/results/[id]/download]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
