'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

export default function RegisterPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    studentId: '',
    phone: '',
    organizationSlug: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState('')

  const validate = () => {
    const e: Record<string, string> = {}
    if (!form.fullName.trim())              e.fullName = 'Full name is required'
    if (!form.email.trim())                 e.email = 'Email is required'
    if (!/\S+@\S+\.\S+/.test(form.email))   e.email = 'Enter a valid email'
    if (form.password.length < 8)           e.password = 'Password must be at least 8 characters'
    if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match'
    if (!form.organizationSlug.trim())      e.organizationSlug = 'Organization code is required'
    return e
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setServerError('')
    const errs = validate()
    if (Object.keys(errs).length > 0) { setErrors(errs); return }
    setErrors({})
    setLoading(true)

    try {
      // First resolve org slug to ID
      const orgRes = await fetchWithAuth(`/api/organizations?slug=${form.organizationSlug}`)
      if (!orgRes.ok) {
        setServerError('Organization code not found. Please check with your institution.')
        return
      }
      const { organization } = await orgRes.json()

      const res = await fetchWithAuth('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName:       form.fullName,
          email:          form.email,
          password:       form.password,
          studentId:      form.studentId || undefined,
          phone:          form.phone || undefined,
          organizationId: organization.id,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setServerError(data.error ?? 'Registration failed')
        return
      }

      router.push('/login?registered=1')
    } catch {
      setServerError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const field = (name: keyof typeof form, label: string, type = 'text', placeholder = '') => (
    <div>
      <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">{label}</label>
      <input
        type={type}
        value={form[name]}
        onChange={(e) => setForm((p) => ({ ...p, [name]: e.target.value }))}
        placeholder={placeholder}
        className={`w-full px-3 py-2.5 bg-[#151b2e] border rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500 transition-colors ${
          errors[name] ? 'border-red-500/50' : 'border-[#2a3350] hover:border-[#3a4a6a]'
        }`}
      />
      {errors[name] && <p className="mt-1 text-xs text-red-400">{errors[name]}</p>}
    </div>
  )

  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-4 py-12">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-600/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <div>
            <p className="text-xl font-bold text-[#e8eaf0]">ExamCore</p>
            <p className="text-xs text-[#6b7494] tracking-wider uppercase">Student Registration</p>
          </div>
        </div>

        <div className="bg-[#141929] border border-[#2a3350] rounded-2xl p-7">
          <h2 className="text-lg font-semibold text-[#e8eaf0] mb-1">Create your account</h2>
          <p className="text-sm text-[#6b7494] mb-6">
            Register to access your institution's examination portal.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {field('fullName',         'Full Name',              'text', 'e.g. Adaeze Okonkwo')}
            {field('email',            'Email Address',          'email','your@institution.edu.ng')}

            <div className="grid grid-cols-2 gap-3">
              {field('password',        'Password',              'password', 'Min 8 characters')}
              {field('confirmPassword', 'Confirm Password',      'password', 'Repeat password')}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {field('studentId', 'Student / Matric Number', 'text', 'Optional')}
              {field('phone',     'Phone Number',            'tel',  '+234 8XX...')}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">
                Institution Code <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.organizationSlug}
                onChange={(e) => setForm((p) => ({ ...p, organizationSlug: e.target.value.toLowerCase() }))}
                placeholder="e.g. unilag"
                className={`w-full px-3 py-2.5 bg-[#151b2e] border rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500 font-mono transition-colors ${
                  errors.organizationSlug ? 'border-red-500/50' : 'border-[#2a3350] hover:border-[#3a4a6a]'
                }`}
              />
              {errors.organizationSlug && (
                <p className="mt-1 text-xs text-red-400">{errors.organizationSlug}</p>
              )}
              <p className="mt-1 text-[10px] text-[#6b7494]">
                Provided by your institution (e.g. university slug)
              </p>
            </div>

            {serverError && (
              <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="12" y1="8" x2="12" y2="12"/>
                  <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p className="text-xs text-red-400">{serverError}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
            >
              {loading && (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              )}
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-[#2a3350] text-center">
            <p className="text-sm text-[#6b7494]">
              Already have an account?{' '}
              <Link href="/login" className="text-blue-400 hover:text-blue-300 transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
