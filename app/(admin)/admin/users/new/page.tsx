'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Input, Button, Select } from '@/components/ui'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

const ROLE_OPTIONS = [
  { value: 'student',     label: 'Student' },
  { value: 'examiner',    label: 'Examiner' },
  { value: 'invigilator', label: 'Invigilator' },
  { value: 'admin',       label: 'Admin' },
]

export default function NewUserPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [form, setForm] = useState({
    fullName:  '',
    email:     '',
    password:  '',
    role:      'student',
    studentId: '',
    phone:     '',
  })

  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.fullName.trim())    { setError('Full name is required'); return }
    if (!form.email.trim())       { setError('Email is required'); return }
    if (form.password.length < 8) { setError('Password must be at least 8 characters'); return }
    setError('')
    setLoading(true)

    try {
      const res = await fetchWithAuth('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Failed to create user'); return }
      router.push('/admin/users')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AdminShell title="Add User">
      <form onSubmit={handleSubmit} className="max-w-lg space-y-5">
        <Card>
          <CardHeader title="User Details" />
          <div className="p-5 space-y-4">
            <Input
              label="Full Name *"
              value={form.fullName}
              onChange={(e) => set('fullName', e.target.value)}
              placeholder="e.g. Adaeze Okonkwo"
              required
            />
            <Input
              label="Email Address *"
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="student@institution.edu.ng"
              required
            />
            <Input
              label="Password *"
              type="password"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              placeholder="Min 8 characters"
              hint="User can change this after first login"
              required
            />
            <Select
              label="Role"
              options={ROLE_OPTIONS}
              value={form.role}
              onChange={(e) => set('role', e.target.value)}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Student / Staff ID"
                value={form.studentId}
                onChange={(e) => set('studentId', e.target.value)}
                placeholder="e.g. CSC/2021/001"
              />
              <Input
                label="Phone Number"
                type="tel"
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                placeholder="+234 8XX..."
              />
            </div>
          </div>
        </Card>

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <p className="text-sm text-red-400">{error}</p>
          </div>
        )}

        <div className="flex gap-3">
          <Button type="submit" loading={loading}>Create User</Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </AdminShell>
  )
}
