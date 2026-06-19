'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { clsx } from 'clsx'

const SUPER_ADMIN_NAV = [
  {
    section: 'Platform',
    href: '/super-admin/dashboard',
    label: 'Dashboard',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  },
  {
    href: '/super-admin/organizations',
    label: 'Organizations',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  },
  {
    section: 'Insights',
    href: '/super-admin/analytics',
    label: 'Global Analytics',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  },
  {
    href: '/super-admin/billing',
    label: 'Subscriptions',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  },
]

export default function SuperAdminShell({
  children,
  title,
}: {
  children: React.ReactNode
  title: string
}) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  return (
    <div className="flex h-screen bg-[#0a0d14] overflow-hidden">
      {/* Overlay */}
      {open && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setOpen(false)} />
      )}

      {/* Sidebar */}
      <nav className={clsx(
        'fixed top-0 left-0 bottom-0 w-60 bg-[#0f1320] border-r border-[#2a3350] flex flex-col z-50 transition-transform duration-300',
        'lg:relative lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="flex items-center gap-3 px-4 py-5 border-b border-[#2a3350]">
          <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-[#e8eaf0]">ExamCore</p>
            <p className="text-[10px] text-violet-400 font-semibold uppercase tracking-wider">Super Admin</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2 px-2">
          {SUPER_ADMIN_NAV.map((item, i) => {
            const active = pathname === item.href
            const prevSection = SUPER_ADMIN_NAV[i - 1]?.section
            return (
              <div key={item.href}>
                {item.section && item.section !== prevSection && (
                  <p className="px-3 pt-4 pb-1.5 text-[10px] font-bold text-[#6b7494] uppercase tracking-wider">
                    {item.section}
                  </p>
                )}
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all mb-0.5',
                    active
                      ? 'bg-violet-500/10 text-violet-400 border border-violet-500/20'
                      : 'text-[#9aa3c0] hover:text-[#e8eaf0] hover:bg-[#141929]'
                  )}
                >
                  <span className={active ? 'text-violet-400' : 'text-[#6b7494]'}>{item.icon}</span>
                  {item.label}
                </Link>
              </div>
            )
          })}
        </div>

        <div className="border-t border-[#2a3350] p-3">
          <div className="flex items-center gap-2.5 px-2 py-2 mb-1">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
              SA
            </div>
            <div>
              <p className="text-xs font-semibold text-[#e8eaf0]">Super Admin</p>
              <p className="text-[10px] text-[#6b7494]">Platform Administrator</p>
            </div>
          </div>
          <a href="/api/auth/logout" className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#6b7494] hover:text-[#e8eaf0] hover:bg-[#141929] transition-all">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Sign out
          </a>
        </div>
      </nav>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 bg-[#0a0d14] border-b border-[#2a3350] flex items-center px-4 gap-3 flex-shrink-0 sticky top-0 z-30">
          <button className="lg:hidden text-[#6b7494] hover:text-[#e8eaf0] p-1" onClick={() => setOpen(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
          <h1 className="text-base font-semibold text-[#e8eaf0] flex-1">{title}</h1>
          <span className="text-xs font-semibold text-violet-400 bg-violet-500/10 border border-violet-500/20 px-3 py-1 rounded-full">
            SUPER ADMIN
          </span>
        </header>
        <main className="flex-1 overflow-y-auto p-5 md:p-6">{children}</main>
      </div>
    </div>
  )
}
