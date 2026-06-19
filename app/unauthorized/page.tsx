import Link from 'next/link'

export default function UnauthorizedPage() {
  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-6">
      <div className="text-center max-w-sm">
        <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.5">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-[#e8eaf0] mb-2">Access Denied</h1>
        <p className="text-sm text-[#9aa3c0] mb-6">
          You don't have permission to access this page. Contact your administrator if you believe this is an error.
        </p>
        <div className="flex gap-3 justify-center">
          <Link href="/">
            <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
              Go to Dashboard
            </button>
          </Link>
          <Link href="/login">
            <button className="px-4 py-2 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] text-sm rounded-lg hover:bg-[#252d4a] transition-colors">
              Sign In Again
            </button>
          </Link>
        </div>
      </div>
    </div>
  )
}
