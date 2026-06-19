'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, Badge } from '@/components/ui'
import Link from 'next/link'
import { fetchWithAuth } from '@/lib/fetchWithAuth'
import { redirect } from 'next/dist/server/api-utils'

export default function EditUserPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState(false)

  useEffect(() => {
    fetchWithAuth(`/api/admin/users/${id}`)
      .then((r) => r.json())
      .then((d) => setUser(d.user))
  }, [id])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true)
    const form = new FormData(e.currentTarget)
    await fetchWithAuth(`/api/admin/users/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName:  form.get('fullName'),
        phone:     form.get('phone'),
        studentId: form.get('studentId'),
        role:      form.get('role'),
      }),
    })
    setSaving(false)
    router.refresh()
  }

  const handleToggleActive = async () => {
    setToggling(true)
    await fetchWithAuth(`/api/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !user.isActive }),
    })
    setUser((prev: any) => ({ ...prev, isActive: !prev.isActive }))
    setToggling(false)
  }

  const ROLE_COLOR: Record<string, string> = {
    admin: 'blue', examiner: 'purple', invigilator: 'amber',
    student: 'cyan', super_admin: 'gray',
  }

  // if (!user) return null
  if (!user) redirect('/login')

  return (
    <AdminShell
      title={user.fullName}
      actions={
        <Link href="/admin/users">
          <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
            ← Back to Users
          </button>
        </Link>
      }
    >
      <div className="max-w-2xl space-y-5">
        <Card>
          <div className="p-5">
            <div className="flex items-center gap-4 mb-5">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-xl font-bold flex-shrink-0">
                {user.fullName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-lg font-bold text-[#e8eaf0]">{user.fullName}</h2>
                  <Badge variant={(ROLE_COLOR[user.role] ?? 'gray') as any}>{user.role}</Badge>
                  <Badge variant={user.isActive ? 'green' : 'red'}>{user.isActive ? 'Active' : 'Disabled'}</Badge>
                </div>
                <p className="text-sm text-[#9aa3c0]">{user.email}</p>
                {user.studentId && <p className="text-xs text-[#6b7494] font-mono mt-0.5">{user.studentId}</p>}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              {[
                { label: 'Exam Sessions',  value: user._count?.examSessions },
                { label: 'Results',        value: user._count?.results },
                { label: 'Email Verified', value: user.emailVerifiedAt ? 'Yes' : 'Pending' },
                { label: 'Last Login',     value: user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString('en-NG') : 'Never' },
              ].map((s) => (
                <div key={s.label} className="bg-[#0f1320] rounded-lg p-3">
                  <p className="text-[10px] text-[#6b7494] uppercase tracking-wider mb-0.5">{s.label}</p>
                  <p className="text-sm font-semibold text-[#e8eaf0]">{String(s.value)}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Full Name</label>
                  <input defaultValue={user.fullName} name="fullName"
                    className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Phone</label>
                  <input defaultValue={user.phone ?? ''} name="phone" type="tel"
                    className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Student ID</label>
                  <input defaultValue={user.studentId ?? ''} name="studentId"
                    className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Role</label>
                  <select name="role" defaultValue={user.role}
                    className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500">
                    {['student', 'examiner', 'invigilator', 'admin'].map((r) => (
                      <option key={r} value={r} className="bg-[#141929]">{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
                <button type="button" onClick={handleToggleActive} disabled={toggling}
                  className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors disabled:opacity-50 ${
                    user.isActive
                      ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
                      : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                  }`}>
                  {toggling ? '...' : user.isActive ? 'Disable Account' : 'Enable Account'}
                </button>
              </div>
            </form>
          </div>
        </Card>
      </div>
    </AdminShell>
  )
}