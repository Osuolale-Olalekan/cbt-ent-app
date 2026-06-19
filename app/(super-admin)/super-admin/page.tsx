import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import AdminShell from '@/components/admin/AdminShell'
import { StatCard, Card, CardHeader, Badge } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

async function getSuperAdminData() {
  const [
    totalOrgs,
    totalUsers,
    totalExams,
    totalSessions,
    recentOrgs,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.user.count(),
    prisma.exam.count(),
    prisma.examSession.count(),
    prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        _count: { select: { users: true, exams: true } },
      },
    }),
  ])

  return { totalOrgs, totalUsers, totalExams, totalSessions, recentOrgs }
}

export default async function SuperAdminPage() {
  const user = await requireRole(['super_admin']).catch(() => null)
//   if (!user) return null
if (!user) redirect('/login')

  const data = await getSuperAdminData()

  return (
    <AdminShell title="Super Admin">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Organizations" value={data.totalOrgs} color="blue" />
        <StatCard label="Total Users" value={data.totalUsers} color="green" />
        <StatCard label="Total Exams" value={data.totalExams} color="purple" />
        <StatCard label="Total Sessions" value={data.totalSessions} color="amber" />
      </div>

      <Card>
        <CardHeader title="Recent Organizations">
          <Link href="/super-admin/orgs" className="text-xs text-blue-400 hover:text-blue-300">
            View all →
          </Link>
        </CardHeader>
        <div>
          {data.recentOrgs.length === 0 ? (
            <p className="text-sm text-[#6b7494] text-center py-8">No organizations yet</p>
          ) : (
            data.recentOrgs.map((org) => (
              <Link key={org.id} href={`/super-admin/orgs/${org.id}`}>
                <div className="flex items-center gap-3 px-5 py-3.5 border-b border-[#2a3350] hover:bg-[#0f1320] transition-colors last:border-0 cursor-pointer">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#e8eaf0]">{org.name}</p>
                    <p className="text-xs text-[#6b7494] mt-0.5">
                      {org._count.users} users · {org._count.exams} exams
                    </p>
                  </div>
                  <Badge variant={org.isActive ? 'green' : 'red'}>
                    {org.isActive ? 'active' : 'inactive'}
                  </Badge>
                </div>
              </Link>
            ))
          )}
        </div>
      </Card>
    </AdminShell>
  )
}