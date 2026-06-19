import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { CreateQuestionSchema } from '@/lib/validations'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const { id } = await params
    const question = await prisma.question.findUnique({ where: { id } })
    if (!question) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ question })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = CreateQuestionSchema.partial().safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', issues: parsed.error.flatten() }, { status: 400 })
    }
    const { id } = await params
    const question = await prisma.question.update({ where: { id }, data: parsed.data })
    return NextResponse.json({ question })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const { id } = await params
    await prisma.question.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
