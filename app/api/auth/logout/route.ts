import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyRefreshToken } from '@/lib/auth'
import bcrypt from 'bcryptjs'

export async function POST(req: NextRequest) {
  try {
    const refreshToken = req.cookies.get('refresh_token')?.value

    if (refreshToken) {
      const payload = verifyRefreshToken(refreshToken)
      if (payload) {
        // Revoke all refresh tokens for this user
        await prisma.refreshToken.updateMany({
          where: { userId: payload.sub, revokedAt: null },
          data: { revokedAt: new Date() },
        })
      }
    }

    const response = NextResponse.json({ success: true })
    response.cookies.delete('access_token')
    response.cookies.delete('refresh_token')
    return response
  } catch {
    const response = NextResponse.json({ success: true })
    response.cookies.delete('access_token')
    response.cookies.delete('refresh_token')
    return response
  }
}

// GET /logout redirects to login (for link-based logout)
export async function GET(req: NextRequest) {
  const response = NextResponse.redirect(new URL('/login', req.url))
  response.cookies.delete('access_token')
  response.cookies.delete('refresh_token')
  return response
}

