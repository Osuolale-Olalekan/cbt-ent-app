// Admin route group — AdminShell is applied per-page so each page controls its own title/actions
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
