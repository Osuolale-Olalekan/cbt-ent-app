import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const slug = searchParams.get('slug')

    if (!slug) {
      return NextResponse.json({ error: 'slug is required' }, { status: 400 })
    }

    const org = await prisma.organization.findUnique({
      where: { slug: slug.toLowerCase() },
      select: { id: true, name: true, slug: true, isActive: true, settings: true },
    })

    if (!org || !org.isActive) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    const settings = org.settings as Record<string, unknown>

    return NextResponse.json({
      organization: {
        id:                    org.id,
        name:                  org.name,
        slug:                  org.slug,
        allowSelfRegistration: settings.allowSelfRegistration !== false,
      },
    })
  } catch (err) {
    console.error('[GET /api/organizations]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
