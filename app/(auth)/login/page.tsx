'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input, Button } from '@/components/ui'


export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error ?? 'Login failed')
        return
      }

      const { user } = data
      // Redirect based on role
      if (user.role === 'student') {
        router.push('/dashboard')
      } else if (user.role === 'super_admin') {
        router.push('/super-admin')
      } else {
        router.push('/admin/dashboard')
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-4">
      {/* Background gradient */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-600/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-3 justify-center mb-8">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="M9 12l2 2 4-4"/><path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z"/>
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#e8eaf0]">ExamCore</h1>
            <p className="text-xs text-[#6b7494] tracking-wider uppercase">CBT Platform</p>
          </div>
        </div>

        {/* Card */}
        <div className="bg-[#141929] border border-[#2a3350] rounded-2xl p-8">
          <h2 className="text-lg font-semibold text-[#e8eaf0] mb-1">Sign in to your account</h2>
          <p className="text-sm text-[#6b7494] mb-6">Enterprise Computer-Based Testing System</p>

          <form onSubmit={handleLogin} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@institution.edu.ng"
              required
              autoComplete="email"
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              required
              autoComplete="current-password"
            />

            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p className="text-xs text-red-400">{error}</p>
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-[#6b7494]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" className="accent-blue-600" /> Remember me
              </label>
              <a href="/forgot-password" className="text-blue-400 hover:text-blue-300 transition-colors">
                Forgot password?
              </a>
            </div>

            <Button type="submit" fullWidth loading={loading} size="lg">
              Sign In
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#2a3350] text-center">
            <p className="text-xs text-[#6b7494]">
              Don't have an account?{' '}
              <a href="/register" className="text-blue-400 hover:text-blue-300 transition-colors">
                Register
              </a>
            </p>
          </div>

          {/* Dev hint */}
          {process.env.NODE_ENV === 'development' && (
            <div className="mt-4 p-3 bg-[#0f1320] border border-[#2a3350] rounded-lg text-xs text-[#6b7494] space-y-1">
              <p className="font-semibold text-[#9aa3c0]">Dev accounts (seed data):</p>
              <p>Admin: admin@unilag.edu.ng</p>
              <p>Student: adaeze@student.unilag.edu.ng</p>
              <p>Password for all: <span className="font-mono text-blue-400">Password123!</span></p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
