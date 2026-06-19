import { redirect } from 'next/navigation'

// /admin/live/[examId] → redirect to /admin/live?examId=xxx
// This allows deep-linking to a specific exam's live monitor
export default function ExamLivePage({ params }: { params: { examId: string } }) {
  redirect(`/admin/live?examId=${params.examId}`)
}
