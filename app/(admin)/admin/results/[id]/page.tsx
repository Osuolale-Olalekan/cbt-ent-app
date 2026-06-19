import { redirect } from 'next/navigation'

// /admin/results/[id] → reuses the student result detail page (admins can see all)
export default async function AdminResultDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect(`/results/${id}`)
}
