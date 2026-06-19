import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { Card, CardHeader, Input, Button } from '@/components/ui'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  const user = await requireRole(['admin', 'super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const [org, adminUser] = await prisma.$transaction([
    prisma.organization.findUnique({
      where: { id: user.orgId },
      select: { name: true, slug: true, plan: true, settings: true, maxStudents: true },
    }),
    prisma.user.findUnique({
      where: { id: user.sub },
      select: { fullName: true, email: true, phone: true, avatarUrl: true },
    }),
  ])

  const orgSettings = (org?.settings ?? {}) as Record<string, unknown>

  return (
    <AdminShell title="Settings">
      <div className="max-w-2xl space-y-5">
        {/* Profile */}
        <Card>
          <CardHeader title="Profile Information" />
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-4 pb-4 border-b border-[#2a3350]">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-xl font-bold">
                {adminUser?.fullName.split(' ').map((n) => n[0]).join('').slice(0, 2) ?? '??'}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#e8eaf0]">{adminUser?.fullName}</p>
                <p className="text-xs text-[#6b7494] capitalize">{user.role.replace('_', ' ')} · {org?.name}</p>
                <button className="text-xs text-blue-400 hover:text-blue-300 transition-colors mt-1">
                  Change photo
                </button>
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Full Name</label>
                <input defaultValue={adminUser?.fullName} className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Email</label>
                <input defaultValue={adminUser?.email} className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Phone (for SMS)</label>
                <input defaultValue={adminUser?.phone ?? ''} placeholder="+234 8XX XXX XXXX" className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
            </div>
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
              Save Changes
            </button>
          </div>
        </Card>

        {/* Organization */}
        <Card>
          <CardHeader title="Organization Settings" />
          <div className="p-5 space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Organization Name</label>
                <input defaultValue={org?.name} className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Slug (URL identifier)</label>
                <input defaultValue={org?.slug} className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500 font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Allow Student Self-Registration</label>
              <div className={`w-9 h-5 rounded-full cursor-pointer relative transition-colors ${orgSettings.allowSelfRegistration ? 'bg-blue-600' : 'bg-[#2a3350]'}`}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${orgSettings.allowSelfRegistration ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
            </div>
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
              Save Organization
            </button>
          </div>
        </Card>

        {/* Security */}
        <Card>
          <CardHeader title="Security" />
          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Current Password</label>
              <input type="password" placeholder="••••••••" className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">New Password</label>
                <input type="password" placeholder="Min 12 characters" className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">Confirm New Password</label>
                <input type="password" placeholder="Repeat new password" className="w-full px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm focus:outline-none focus:border-blue-500" />
              </div>
            </div>
            <button className="px-4 py-2 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
              Update Password
            </button>
          </div>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader title="Notification Preferences" />
          <div className="p-5 space-y-4">
            {[
              { label: 'Email notifications',    sub: 'Exam schedules, results, billing',     on: true  },
              { label: 'SMS via Termii',          sub: 'Critical alerts only',                 on: true  },
              { label: 'WhatsApp messages',       sub: 'Higher open rates in Nigeria',         on: false },
              { label: 'In-app real-time alerts', sub: 'Violation notifications, live events', on: true  },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between py-2 border-b border-[#2a3350] last:border-0">
                <div>
                  <p className="text-sm text-[#e8eaf0] font-medium">{item.label}</p>
                  <p className="text-xs text-[#6b7494]">{item.sub}</p>
                </div>
                <div className={`w-9 h-5 rounded-full cursor-pointer relative transition-colors ${item.on ? 'bg-blue-600' : 'bg-[#2a3350]'}`}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${item.on ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </AdminShell>
  )
}
