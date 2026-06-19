import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";
import { Card, Badge, Table, Th, Td, Tr } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const ROLE_COLORS: Record<
  string,
  "blue" | "purple" | "amber" | "cyan" | "gray"
> = {
  admin: "blue",
  examiner: "purple",
  invigilator: "amber",
  student: "cyan",
  super_admin: "gray",
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; search?: string; page?: string }>;
}) {
  const user = await requireRole(["admin", "super_admin"]).catch(() => null);
  // if (!user) return null
  if (!user) redirect("/login");

  const { role, search, page: pageStr } = await searchParams;
  const page = parseInt(pageStr ?? "1", 10);
  const limit = 50;

  const where: Record<string, unknown> = { organizationId: user.orgId };
  if (role && role !== "all") where.role = role;
  if (search) {
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { studentId: { contains: search, mode: "insensitive" } },
    ];
  }

  const [users, total, roleCounts] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        studentId: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        emailVerifiedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.user.count({ where }),
    prisma.user.groupBy({
      by: ["role"],
      where: { organizationId: user.orgId },
      _count: true,
    }),
  ]);

  const roleCountMap = roleCounts.reduce<Record<string, number>>((acc, r) => {
    acc[r.role] = r._count;
    return acc;
  }, {});

  const TABS = ["all", "student", "examiner", "invigilator", "admin"];

  return (
    <AdminShell
      title="User Management"
      actions={
        <Link href="/admin/users/new">
          <button className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add User
          </button>
        </Link>
      }
    >
      {/* Role summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        {[
          {
            role: "all",
            label: "All Users",
            count: Object.values(roleCountMap).reduce((a, b) => a + b, 0),
          },
          {
            role: "student",
            label: "Students",
            count: roleCountMap.student ?? 0,
          },
          {
            role: "examiner",
            label: "Examiners",
            count: roleCountMap.examiner ?? 0,
          },
          {
            role: "invigilator",
            label: "Invigilators",
            count: roleCountMap.invigilator ?? 0,
          },
          { role: "admin", label: "Admins", count: roleCountMap.admin ?? 0 },
        ].map((r) => (
          <Link
            key={r.role}
            href={`/admin/users${r.role !== "all" ? `?role=${r.role}` : ""}`}
          >
            <div
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                (role ?? "all") === r.role
                  ? "bg-blue-500/10 border-blue-500/30"
                  : "bg-[#141929] border-[#2a3350] hover:border-[#3a4a6a]"
              }`}
            >
              <p className="text-xs text-[#6b7494] mb-1">{r.label}</p>
              <p className="text-xl font-bold text-[#e8eaf0]">{r.count}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Search */}
      <div className="mb-4">
        <form method="GET">
          {role && <input type="hidden" name="role" value={role} />}
          <input
            name="search"
            defaultValue={search}
            placeholder="Search by name, email, or student ID..."
            className="w-full max-w-sm px-3 py-2.5 bg-[#151b2e] border border-[#2a3350] rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] focus:outline-none focus:border-blue-500"
          />
        </form>
      </div>

      <Card>
        <Table>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Student ID</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th>Verified</Th>
              <Th>Last Login</Th>
              <Th>Joined</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="text-center py-12 text-sm text-[#6b7494]"
                >
                  No users found
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                        {u.fullName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#e8eaf0]">
                          {u.fullName}
                        </p>
                        <p className="text-[10px] text-[#6b7494]">{u.email}</p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <span className="font-mono text-xs text-[#6b7494]">
                      {u.studentId ?? "—"}
                    </span>
                  </Td>
                  <Td>
                    <Badge variant={ROLE_COLORS[u.role] ?? "gray"}>
                      {u.role.replace("_", " ")}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge variant={u.isActive ? "green" : "red"}>
                      {u.isActive ? "Active" : "Disabled"}
                    </Badge>
                  </Td>
                  <Td>
                    {u.emailVerifiedAt ? (
                      <span className="text-emerald-400 text-xs">
                        ✓ Verified
                      </span>
                    ) : (
                      <span className="text-amber-400 text-xs">Pending</span>
                    )}
                  </Td>
                  <Td>
                    <span className="text-xs text-[#6b7494]">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleDateString("en-NG", {
                            day: "numeric",
                            month: "short",
                          })
                        : "Never"}
                    </span>
                  </Td>
                  <Td>
                    <span className="text-xs text-[#6b7494]">
                      {new Date(u.createdAt).toLocaleDateString("en-NG", {
                        day: "numeric",
                        month: "short",
                        year: "2-digit",
                      })}
                    </span>
                  </Td>
                  <Td>
                    <div className="flex gap-1.5">
                      <Link href={`/admin/users/${u.id}`}>
                        <button className="px-2 py-1 text-[10px] bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded hover:bg-[#252d4a] transition-colors">
                          Edit
                        </button>
                      </Link>
                      <button
                        className={`px-2 py-1 text-[10px] rounded border transition-colors ${
                          u.isActive
                            ? "bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
                            : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20"
                        }`}
                      >
                        {u.isActive ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </Td>
                </Tr>
              ))
            )}
          </tbody>
        </Table>
      </Card>

      {/* Pagination */}
      {total > limit && (
        <div className="flex items-center justify-between mt-4 text-sm text-[#6b7494]">
          <span>
            Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of{" "}
            {total}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={`/admin/users?${role ? `role=${role}&` : ""}${search ? `search=${search}&` : ""}page=${page - 1}`}
              >
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg text-xs hover:bg-[#252d4a] transition-colors">
                  ← Prev
                </button>
              </Link>
            )}
            {page * limit < total && (
              <Link
                href={`/admin/users?${role ? `role=${role}&` : ""}${search ? `search=${search}&` : ""}page=${page + 1}`}
              >
                <button className="px-3 py-1.5 bg-[#1e2640] border border-[#2a3350] text-[#9aa3c0] rounded-lg text-xs hover:bg-[#252d4a] transition-colors">
                  Next →
                </button>
              </Link>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
