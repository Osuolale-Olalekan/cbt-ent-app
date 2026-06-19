import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/auth'
import { z } from 'zod'
import { fetchWithAuth } from '@/lib/fetchWithAuth'

const AIGradeSchema = z.object({
  answerId: z.string().cuid(),
})

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole(['admin', 'examiner', 'super_admin'])
    const body = await req.json()
    const parsed = AIGradeSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed' }, { status: 400 })
    }

    const { answerId } = parsed.data

    const answer = await prisma.answer.findUnique({
      where: { id: answerId },
      include: {
        question: {
          select: {
            question: true,
            marks: true,
            type: true,
            correctAnswer: true,
            explanation: true,
          },
        },
        session: {
          select: { exam: { select: { organizationId: true } } },
        },
      },
    })

    if (!answer) return NextResponse.json({ error: 'Answer not found' }, { status: 404 })
    if (answer.session.exam.organizationId !== user.orgId && user.role !== 'super_admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (!answer.answer) {
      return NextResponse.json({ error: 'Student left no answer to grade' }, { status: 400 })
    }

    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: 'AI grading not configured (ANTHROPIC_API_KEY missing)' }, { status: 503 })
    }

    // Construct grading prompt
    const prompt = `You are an expert academic examiner. Grade the following student answer.

QUESTION (${answer.question.marks} marks):
${answer.question.question}

${answer.question.correctAnswer ? `MODEL ANSWER / KEY POINTS:\n${answer.question.correctAnswer}\n` : ''}
${answer.question.explanation ? `MARKING GUIDANCE:\n${answer.question.explanation}\n` : ''}

STUDENT ANSWER:
${answer.answer}

TASK:
1. Evaluate the student's answer against the question and any model answer provided.
2. Award marks out of ${answer.question.marks}.
3. Provide a brief justification (2-3 sentences) explaining the awarded marks.
4. Note any key points that were included or missing.

Respond ONLY with valid JSON in this exact format:
{
  "suggestedMarks": <integer between 0 and ${answer.question.marks}>,
  "justification": "<2-3 sentence explanation>",
  "keyPointsHit": ["<point>", ...],
  "keyPointsMissed": ["<point>", ...]
}`

    const response = await fetchWithAuth('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 800,
        messages: [{ role: 'user', content: prompt }],
      }),
    })

    if (!response.ok) {
      const err = await response.text()
      console.error('[AI Grade] Anthropic API error:', err)
      return NextResponse.json({ error: 'AI grading service unavailable' }, { status: 503 })
    }

    const data = await response.json()
    const text = data.content?.[0]?.text ?? ''

    let result
    try {
      // Strip any markdown code fences if present
      const clean = text.replace(/```json|```/g, '').trim()
      result = JSON.parse(clean)
    } catch {
      return NextResponse.json({ error: 'AI returned an invalid response format' }, { status: 502 })
    }

    // Clamp suggested marks to valid range
    const suggestedMarks = Math.max(0, Math.min(answer.question.marks, Math.round(result.suggestedMarks)))

    return NextResponse.json({
      suggestedMarks,
      justification:    result.justification ?? '',
      keyPointsHit:     result.keyPointsHit ?? [],
      keyPointsMissed:  result.keyPointsMissed ?? [],
      maxMarks:         answer.question.marks,
      // Examiner must confirm — never auto-apply
      requiresConfirmation: true,
    })
  } catch (err) {
    console.error('[POST /api/results/ai-grade]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
