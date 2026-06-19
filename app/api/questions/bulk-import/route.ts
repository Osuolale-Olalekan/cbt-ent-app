import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'

// Expected CSV columns:
// question,type,option_a,option_b,option_c,option_d,correct_answer,marks,difficulty,explanation,tags
const RowSchema = z.object({
  question: z.string().min(1),
  type: z.enum(['mcq', 'multi_select', 'theory', 'fill_blank', 'true_false']).default('mcq'),
  option_a: z.string().optional(),
  option_b: z.string().optional(),
  option_c: z.string().optional(),
  option_d: z.string().optional(),
  correct_answer: z.string().optional(),
  marks: z.coerce.number().int().min(0).default(1),
  difficulty: z.enum(['easy', 'medium', 'hard', 'expert']).default('medium'),
  explanation: z.string().optional(),
  tags: z.string().optional(), // comma-separated
})

function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split('\n').filter((l) => l.trim())
  if (lines.length < 2) return []

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase())
  return lines.slice(1).map((line) => {
    const values = line.split(',')
    return headers.reduce<Record<string, string>>((obj, header, i) => {
      obj[header] = (values[i] ?? '').trim()
      return obj
    }, {})
  })
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const examId = formData.get('examId') as string | null
    const bankId = formData.get('bankId') as string | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const text = await file.text()
    const rows = parseCSV(text)

    if (rows.length === 0) {
      return NextResponse.json({ error: 'No valid rows found in CSV' }, { status: 400 })
    }

    const results = { imported: 0, skipped: 0, errors: [] as string[] }

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const parsed = RowSchema.safeParse(row)

      if (!parsed.success) {
        results.skipped++
        results.errors.push(`Row ${i + 2}: ${parsed.error.issues[0].message}`)
        continue
      }

      const d = parsed.data
      const options =
        d.type === 'mcq' || d.type === 'multi_select'
          ? [
              d.option_a ? { id: 'a', text: d.option_a } : null,
              d.option_b ? { id: 'b', text: d.option_b } : null,
              d.option_c ? { id: 'c', text: d.option_c } : null,
              d.option_d ? { id: 'd', text: d.option_d } : null,
            ].filter(Boolean)
          : null

      await prisma.question.create({
        data: {
          question: d.question,
          type: d.type,
          options: options ?? undefined,
          correctAnswer: d.correct_answer || null,
          marks: d.marks,
          difficulty: d.difficulty,
          explanation: d.explanation || null,
          tags: d.tags ? d.tags.split(';').map((t) => t.trim()) : [],
          examId: examId ?? undefined,
          bankId: bankId ?? undefined,
          orderIndex: i,
        },
      })

      results.imported++
    }

    return NextResponse.json(results)
  } catch (err) {
    console.error('[POST /api/questions/bulk-import]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
