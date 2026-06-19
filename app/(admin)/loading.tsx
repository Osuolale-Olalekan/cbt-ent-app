export default function AdminLoading() {
  return (
    <div className="flex h-screen bg-[#0a0d14]">
      {/* Sidebar skeleton */}
      <div className="w-60 bg-[#0f1320] border-r border-[#2a3350] flex flex-col gap-2 p-4">
        <div className="h-8 bg-[#1e2640] rounded-lg animate-pulse mb-4" />
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-8 bg-[#1e2640] rounded-lg animate-pulse" style={{ opacity: 1 - i * 0.08 }} />
        ))}
      </div>
      {/* Main content skeleton */}
      <div className="flex-1 p-6 space-y-4">
        <div className="h-8 bg-[#141929] rounded-lg animate-pulse w-48" />
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 bg-[#141929] rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-[#141929] rounded-xl animate-pulse" />
      </div>
    </div>
  )
}
