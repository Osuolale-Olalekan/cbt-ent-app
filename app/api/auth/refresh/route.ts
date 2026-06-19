import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import {
  validateAndRotateRefreshToken,
  signAccessToken,
  signRefreshToken,
  storeRefreshToken,
} from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const refreshToken = req.cookies.get('refresh_token')?.value

    if (!refreshToken) {
      return NextResponse.json({ error: 'No refresh token' }, { status: 401 })
    }

    const { userId, valid } = await validateAndRotateRefreshToken(refreshToken)

    if (!valid || !userId) {
      const response = NextResponse.json({ error: 'Invalid or expired refresh token' }, { status: 401 })
      response.cookies.delete('access_token')
      response.cookies.delete('refresh_token')
      return response
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, organizationId: true, isActive: true },
    })

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User not found or disabled' }, { status: 401 })
    }

    const tokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      orgId: user.organizationId,
    }

    const newAccessToken = signAccessToken(tokenPayload)
    const newRefreshToken = signRefreshToken(tokenPayload)

    await storeRefreshToken(user.id, newRefreshToken)

    const isProduction = process.env.NODE_ENV === 'production'
    const response = NextResponse.json({ success: true })

    response.cookies.set('access_token', newAccessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      maxAge: 60 * 15,
      path: '/',
    })

    response.cookies.set('refresh_token', newRefreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'strict',
      maxAge: 60 * 60 * 24 * 7,
      path: '/api/auth/refresh',
    })

    return response
  } catch (err) {
    console.error('[POST /api/auth/refresh]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
