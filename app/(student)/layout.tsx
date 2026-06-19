// Student route group — exam page uses its own isolated layout; other pages use inline nav
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
