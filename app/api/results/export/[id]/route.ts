import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import ExcelJS from 'exceljs'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const { searchParams } = new URL(req.url)
    const format = searchParams.get('format') ?? 'excel'

    // params.id is examId for bulk export
    const { id } = await params
    const exam = await prisma.exam.findUnique({
      where: { id, organizationId: user.orgId },
      select: { title: true, totalMarks: true, passMark: true },
    })

    if (!exam) return NextResponse.json({ error: 'Exam not found' }, { status: 404 })

    const results = await prisma.result.findMany({
      where: { examId: id, isVoided: false },
      include: {
        user: { select: { fullName: true, email: true, studentId: true, phone: true } },
        session: {
          select: {
            startTime: true, endTime: true,
            tabSwitchCount: true, submitTrigger: true, ipAddress: true,
          },
        },
      },
      orderBy: { rank: 'asc' },
    })

    if (format === 'csv') {
      // Simple CSV export
      const rows = [
        ['Rank', 'Student Name', 'Student ID', 'Email', 'Score', 'Total', 'Percentage', 'Grade', 'Status', 'Time Taken (min)', 'Tab Switches', 'Flagged'].join(','),
        ...results.map((r) => {
          const timeTaken = r.session.startTime && r.session.endTime
            ? Math.round((r.session.endTime.getTime() - r.session.startTime.getTime()) / 60000)
            : ''
          return [
            r.rank ?? '',
            `"${r.user.fullName}"`,
            r.user.studentId ?? '',
            r.user.email,
            r.score,
            exam.totalMarks,
            Math.round(r.percentage),
            r.grade ?? '',
            r.percentage >= exam.passMark ? 'Passed' : 'Failed',
            timeTaken,
            r.session.tabSwitchCount,
            r.isFlagged ? 'Yes' : 'No',
          ].join(',')
        }),
      ].join('\n')

      return new NextResponse(rows, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="results-${id}.csv"`,
        },
      })
    }

    // Excel export with ExcelJS
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'ExamCore CBT Platform'
    workbook.created = new Date()

    const sheet = workbook.addWorksheet('Results', {
      pageSetup: { fitToPage: true, orientation: 'landscape' },
    })

    // Header styling
    const headerFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1D4ED8' },
    }

    sheet.columns = [
      { header: 'Rank',          key: 'rank',        width: 8  },
      { header: 'Student Name',  key: 'name',        width: 28 },
      { header: 'Student ID',    key: 'studentId',   width: 18 },
      { header: 'Email',         key: 'email',       width: 28 },
      { header: 'Score',         key: 'score',       width: 10 },
      { header: 'Total Marks',   key: 'total',       width: 12 },
      { header: 'Percentage',    key: 'pct',         width: 12 },
      { header: 'Grade',         key: 'grade',       width: 10 },
      { header: 'Status',        key: 'status',      width: 12 },
      { header: 'Time (min)',    key: 'time',        width: 12 },
      { header: 'Tab Switches',  key: 'tabs',        width: 14 },
      { header: 'Submit Method', key: 'trigger',     width: 16 },
      { header: 'Flagged',       key: 'flagged',     width: 10 },
      { header: 'IP Address',    key: 'ip',          width: 16 },
    ]

    // Style header row
    const headerRow = sheet.getRow(1)
    headerRow.eachCell((cell) => {
      cell.fill = headerFill
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
    })
    headerRow.height = 22

    // Data rows
    results.forEach((r) => {
      const passed = r.percentage >= exam.passMark
      const timeTaken =
        r.session.startTime && r.session.endTime
          ? Math.round((r.session.endTime.getTime() - r.session.startTime.getTime()) / 60000)
          : null

      const row = sheet.addRow({
        rank: r.rank,
        name: r.user.fullName,
        studentId: r.user.studentId ?? '',
        email: r.user.email,
        score: r.score,
        total: exam.totalMarks,
        pct: `${Math.round(r.percentage)}%`,
        grade: r.grade ?? '',
        status: passed ? 'Passed' : 'Failed',
        time: timeTaken,
        tabs: r.session.tabSwitchCount,
        trigger: r.session.submitTrigger ?? 'manual',
        flagged: r.isFlagged ? 'Yes' : 'No',
        ip: r.session.ipAddress ?? '',
      })

      // Color-code status cell
      const statusCell = row.getCell('status')
      statusCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: passed ? 'FFD1FAE5' : 'FFFEE2E2' },
      }
      statusCell.font = { color: { argb: passed ? 'FF065F46' : 'FF991B1B' }, bold: true }

      // Flag cell
      if (r.isFlagged) {
        row.getCell('flagged').fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFEF3C7' },
        }
      }
    })

    // Summary tab
    const summarySheet = workbook.addWorksheet('Summary')
    summarySheet.addRow(['Exam', exam.title])
    summarySheet.addRow(['Total Students', results.length])
    summarySheet.addRow(['Passed', results.filter((r) => r.percentage >= exam.passMark).length])
    summarySheet.addRow(['Failed', results.filter((r) => r.percentage < exam.passMark).length])
    summarySheet.addRow(['Average Score', `${Math.round(results.reduce((s, r) => s + r.percentage, 0) / Math.max(1, results.length))}%`])
    summarySheet.addRow(['Highest Score', `${Math.max(...results.map((r) => r.percentage))}%`])
    summarySheet.addRow(['Lowest Score', `${Math.min(...results.map((r) => r.percentage))}%`])
    summarySheet.addRow(['Flagged Sessions', results.filter((r) => r.isFlagged).length])
    summarySheet.addRow(['Export Date', new Date().toLocaleString('en-NG')])

    summarySheet.getColumn(1).width = 20
    summarySheet.getColumn(2).width = 30
    summarySheet.getColumn(1).eachCell((cell) => { cell.font = { bold: true } })

    const buffer = await workbook.xlsx.writeBuffer()

    return new NextResponse(Buffer.from(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="results-${exam.title.slice(0, 30)}.xlsx"`,
      },
    })
  } catch (err) {
    console.error('[GET /api/results/export/[id]]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
