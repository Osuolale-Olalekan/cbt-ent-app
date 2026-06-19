import Link from 'next/link'

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-6">
      <div className="text-center max-w-sm">
        <div className="text-7xl font-black text-[#1e2640] mb-4 tracking-tighter">404</div>
        <h1 className="text-xl font-bold text-[#e8eaf0] mb-2">Page Not Found</h1>
        <p className="text-sm text-[#9aa3c0] mb-6">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link href="/">
          <button className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors">
            Back to Home
          </button>
        </Link>
      </div>
    </div>
  )
}
