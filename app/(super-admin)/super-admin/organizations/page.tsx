import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import SuperAdminShell from '@/components/admin/SuperAdminShell'
import { Card, Badge, Table, Th, Td, Tr } from '@/components/ui'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

const PLAN_COLOR: Record<string, 'purple' | 'blue' | 'green' | 'gray'> = {
  enterprise:   'purple',
  professional: 'blue',
  starter:      'green',
  free:         'gray',
}

export default async function SuperAdminOrgsPage({
  searchParams,
}: {
  searchParams: { plan?: string; search?: string; page?: string }
}) {
  const user = await requireRole(['super_admin']).catch(() => null)
  // if (!user) return null
  if (!user) redirect('/login')

  const page  = parseInt(searchParams.page ?? '1', 10)
  const limit = 30

  const where: Record<string, unknown> = {}
  if (searchParams.plan && searchParams.plan !== 'all') where.plan = searchParams.plan
  if (searchParams.search) {
    where.OR = [
      { name: { contains: searchParams.search, mode: 'insensitive' } },
      { slug: { contains: searchParams.search, mode: 'insensitive' } },
    ]
  }

  const [orgs, total] = await prisma.$transaction([
    prisma.organization.findMany({
      where,
      include: {
        _count: { select: { users: true, exams: true } },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { status: true, provider: true, currentPeriodEnd: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.organization.count({ where }),
  ])

  return (
    <SuperAdminShell title="Organizations">
      {/* Filters */}
      <div className="flex gap-2 mb-5 flex-wrap items-center">
        {['all', 'free', 'starter', 'professional', 'enterprise'].map((plan) => (
          <Link key={plan} href={`/super-admin/organizations${plan !== 'all' ? `?plan=${plan}` : ''}`}>
            <button className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all border ${
              (searchParams.plan ?? 'all') === plan
                ? 'bg-violet-500/10 border-violet-500/30 text-violet-400'
                : 'bg-[#141929] border-[#2a3350] text-[#6b7494] hover:border-[#3a4a6a]'
            }`}>
              {plan}
            </button>
          </Link>
        ))}
        <form method="GET" className="ml-auto flex gap-2">
          {searchParams.plan && <input type="hidden" name="plan" value={searchParams.plan} />}
          <input
            name="search"
            defaultValue={searchParams.search}
            placeholder="Search orgs..."
            className="px-3 py-1.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-xs focus:outline-none focus:border-blue-500 w-48"
          />
        </form>
        <Link href="/super-admin/organizations/new">
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold rounded-lg transition-colors">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            New Org
          </button>
        </Link>
      </div>

      <p className="text-xs text-[#6b7494] mb-3">{total} organizations total</p>

      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Organization</Th>
              <Th>Plan</Th>
              <Th>Seats Used</Th>
              <Th>Exams</Th>
              <Th>Subscription</Th>
              <Th>Expires</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {orgs.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-12 text-sm text-[#6b7494]">No organizations found</td>
              </tr>
            ) : (
              orgs.map((org) => {
                const sub = org.subscriptions[0]
                return (
                  <Tr key={org.id}>
                    <Td>
                      <div>
                        <p className="text-xs font-semibold text-[#e8eaf0]">{org.name}</p>
                        <p className="text-[10px] text-[#6b7494] font-mono">{org.slug}</p>
                      </div>
                    </Td>
                    <Td>
                      <Badge variant={PLAN_COLOR[org.plan] ?? 'gray'}>{org.plan}</Badge>
                    </Td>
                    <Td>
                      <span className="text-xs text-[#9aa3c0]">
                        {org._count.users} / {org.maxStudents}
                      </span>
                    </Td>
                    <Td>
                      <span className="text-xs text-[#9aa3c0]">{org._count.exams}</span>
                    </Td>
                    <Td>
                      {sub ? (
                        <Badge variant={sub.status === 'active' ? 'green' : 'red'}>
                          {sub.provider} · {sub.status}
                        </Badge>
                      ) : (
                        <span className="text-xs text-[#6b7494]">No sub</span>
                      )}
                    </Td>
                    <Td>
                      <span className="text-xs text-[#6b7494]">
                        {org.planExpiresAt
                          ? new Date(org.planExpiresAt).toLocaleDateString('en-NG')
                          : '—'}
                      </span>
                    </Td>
                    <Td>
                      <Badge variant={org.isActive ? 'green' : 'red'}>
                        {org.isActive ? 'Active' : 'Disabled'}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex gap-1.5">
                        <Link href={`/super-admin/organizations/${org.id}`}>
                          <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">
                            Manage
                          </button>
                        </Link>
                        <button className="px-2 py-1 text-[10px] bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded hover:bg-amber-500/20 transition-colors">
                          {org.isActive ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </Td>
                  </Tr>
                )
              })
            )}
          </tbody>
        </Table>
      </Card>

      {total > limit && (
        <div className="flex items-center justify-between mt-4 text-xs text-[#6b7494]">
          <span>{(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={`/super-admin/organizations?page=${page - 1}${searchParams.plan ? `&plan=${searchParams.plan}` : ''}`}>
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg hover:bg-[#252d4a] transition-colors">← Prev</button>
              </Link>
            )}
            {page * limit < total && (
              <Link href={`/super-admin/organizations?page=${page + 1}${searchParams.plan ? `&plan=${searchParams.plan}` : ''}`}>
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg hover:bg-[#252d4a] transition-colors">Next →</button>
              </Link>
            )}
          </div>
        </div>
      )}
    </SuperAdminShell>
  )
}
