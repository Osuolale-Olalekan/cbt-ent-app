'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { clsx } from 'clsx'

interface NavItem {
  href: string
  label: string
  icon: React.ReactNode
  badge?: number
  section?: string
}

interface SidebarProps {
  items: NavItem[]
  userName: string
  userRole: string
  orgName: string
  open: boolean
  onClose: () => void
}

export function Sidebar({ items, userName, userRole, orgName, open, onClose }: SidebarProps) {
  const pathname = usePathname()
  let lastSection = ''

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <nav className={clsx(
        'fixed top-0 left-0 bottom-0 w-60 bg-[#0f1320] border-r border-[#2a3350] flex flex-col z-50 transition-transform duration-300',
        'lg:relative lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full'
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-[#2a3350]">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="M9 12l2 2 4-4"/><path d="M21 12c0 4.97-4.03 9-9 9S3 16.97 3 12 7.03 3 12 3s9 4.03 9 9z"/>
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-[#e8eaf0]">ExamCore</p>
            <p className="text-[10px] text-[#6b7494] font-medium uppercase tracking-wider truncate max-w-[120px]">{orgName}</p>
          </div>
        </div>

        {/* Nav items */}
        <div className="flex-1 overflow-y-auto py-2 px-2">
          {items.map((item) => {
            const showSection = item.section && item.section !== lastSection
            if (item.section) lastSection = item.section
            const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))

            return (
              <div key={item.href}>
                {showSection && (
                  <p className="px-3 pt-4 pb-1.5 text-[10px] font-bold text-[#6b7494] uppercase tracking-wider">
                    {item.section}
                  </p>
                )}
                <Link
                  href={item.href}
                  onClick={onClose}
                  className={clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all mb-0.5 group',
                    active
                      ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      : 'text-[#9aa3c0] hover:text-[#e8eaf0] hover:bg-[#141929]'
                  )}
                >
                  <span className={clsx('flex-shrink-0', active ? 'text-blue-400' : 'text-[#6b7494] group-hover:text-[#9aa3c0]')}>
                    {item.icon}
                  </span>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge && item.badge > 0 && (
                    <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </Link>
              </div>
            )
          })}
        </div>

        {/* User footer */}
        <div className="border-t border-[#2a3350] p-3">
          <div className="flex items-center gap-3 px-2 py-2 mb-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {userName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#e8eaf0] truncate">{userName}</p>
              <p className="text-[10px] text-[#6b7494] capitalize">{userRole.replace('_', ' ')}</p>
            </div>
          </div>
          <a
            href="/api/auth/logout"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-[#6b7494] hover:text-[#e8eaf0] hover:bg-[#141929] transition-all"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Sign out
          </a>
        </div>
      </nav>
    </>
  )
}
