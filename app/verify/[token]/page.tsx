import { prisma } from '@/lib/prisma'
import { notFound } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function VerifyCertificatePage({ params }: { params: { token: string } }) {
  const certificate = await prisma.certificate.findUnique({
    where: { verifyToken: params.token },
    include: {
      user: { select: { fullName: true, studentId: true } },
      organization: { select: { name: true } },
      result: {
        include: {
          exam: { select: { title: true, examType: true } },
        },
      },
    },
  })

  if (!certificate) notFound()

  const { result } = certificate

  return (
    <div className="min-h-screen bg-[#0a0d14] flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        {/* Verified banner */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="w-10 h-10 bg-emerald-500/20 rounded-full flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#22d3a0" strokeWidth="2.5">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <span className="text-lg font-bold text-emerald-400">Certificate Verified</span>
        </div>

        {/* Certificate card */}
        <div className="bg-[#141929] border-2 border-emerald-500/30 rounded-2xl p-8 text-center">
          <p className="text-xs text-[#6b7494] uppercase tracking-wider mb-4">{certificate.organization.name}</p>

          <p className="text-xs text-[#9aa3c0] mb-1">This certifies that</p>
          <h1 className="text-2xl font-bold text-[#e8eaf0] mb-1">{certificate.user.fullName}</h1>
          {certificate.user.studentId && (
            <p className="text-xs text-[#6b7494] mb-4 font-mono">{certificate.user.studentId}</p>
          )}

          <p className="text-xs text-[#9aa3c0] mb-1">has successfully completed</p>
          <h2 className="text-base font-semibold text-blue-400 mb-4">{result.exam.title}</h2>

          <div className="flex justify-center gap-6 mb-6">
            <div className="text-center">
              <p className="text-2xl font-bold text-emerald-400">{Math.round(result.percentage)}%</p>
              <p className="text-xs text-[#6b7494]">Score</p>
            </div>
            <div className="w-px bg-[#2a3350]" />
            <div className="text-center">
              <p className="text-2xl font-bold text-[#e8eaf0]">{result.grade ?? 'Pass'}</p>
              <p className="text-xs text-[#6b7494]">Grade</p>
            </div>
            {result.rank && (
              <>
                <div className="w-px bg-[#2a3350]" />
                <div className="text-center">
                  <p className="text-2xl font-bold text-violet-400">#{result.rank}</p>
                  <p className="text-xs text-[#6b7494]">Rank</p>
                </div>
              </>
            )}
          </div>

          <div className="pt-4 border-t border-[#2a3350]">
            <p className="text-[10px] text-[#6b7494]">
              Issued {new Date(certificate.issuedAt).toLocaleDateString('en-NG', {
                day: 'numeric', month: 'long', year: 'numeric',
              })}
            </p>
            <p className="text-[10px] text-[#6b7494] font-mono mt-1 break-all">{params.token}</p>
          </div>
        </div>

        <p className="text-center text-xs text-[#6b7494] mt-4">
          This certificate was issued by ExamCore CBT Platform and is cryptographically verified.
        </p>
      </div>
    </div>
  )
}
