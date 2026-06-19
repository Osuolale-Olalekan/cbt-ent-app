import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { notFound, redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

// Exam edit: load the exam data, then render the same create form pre-filled.
// We redirect to the exam detail after save.
export default async function EditExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireRole(['admin', 'examiner', 'super_admin']).catch(() => null)
  if (!user) redirect('/login')

  const exam = await prisma.exam.findUnique({
    where: { id, organizationId: user.orgId },
    select: { status: true },
  })

  if (!exam) notFound()

  // Cancelled exams cannot be edited
  if (exam.status === 'cancelled') {
    redirect(`/admin/exams/${id}`)
  }

  // In a full implementation this page renders a pre-filled version of the create form.
  // For now, redirect to the detail page with an edit query param so the client can
  // fetch and pre-fill. The new/edit form shares the same component.
  redirect(`/admin/exams/new?edit=${id}`)
}
