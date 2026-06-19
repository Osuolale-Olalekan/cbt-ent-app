import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { prisma } from './prisma'
import type { Role } from '@prisma/client'


const ACCESS_SECRET  = process.env.JWT_ACCESS_SECRET  ?? 'dev-access-secret-change-in-production'
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-in-production'
const ACCESS_EXPIRES  = process.env.JWT_ACCESS_EXPIRES_IN  ?? '15m'
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES_IN ?? '7d'

export interface JWTPayload {
  sub:   string   // user id
  email: string
  role:  Role
  orgId: string
  iat?:  number
  exp?:  number
}

// ─── Password ─────────────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12) // cost factor 12 per spec
}

export async function comparePassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}

// ─── Token signing ────────────────────────────────────────────────────────────

export function signAccessToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_EXPIRES } as jwt.SignOptions)
}

export function signRefreshToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES } as jwt.SignOptions)
}

export function verifyAccessToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, ACCESS_SECRET) as JWTPayload
  } catch {
    return null
  }
}

export function verifyRefreshToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, REFRESH_SECRET) as JWTPayload
  } catch {
    return null
  }
}

// ─── Cookie helpers (Server Components + Route Handlers only) ─────────────────
// NOTE: cookies() from next/headers only works in Next.js server context.
// For workers, read directly from DB using prisma.

export async function getCurrentUser(): Promise<JWTPayload | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get('access_token')?.value
    if (!token) return null
    return verifyAccessToken(token)
  } catch {
    return null
  }
}

export async function requireAuth(): Promise<JWTPayload> {
  const user = await getCurrentUser()
  if (!user) throw new Error('Unauthorized')
  return user
}

export async function requireRole(allowedRoles: Role[]): Promise<JWTPayload> {
  const user = await requireAuth()
  if (!allowedRoles.includes(user.role)) throw new Error('Forbidden')
  return user
}

// ─── Refresh token DB storage (single-use rotation) ──────────────────────────

export async function storeRefreshToken(userId: string, token: string): Promise<void> {
  const tokenHash = await bcrypt.hash(token, 10)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt },
  })

  // Clean up tokens older than 30 days to prevent DB bloat
  await prisma.refreshToken.deleteMany({
    where: {
      userId,
      OR: [
        { expiresAt: { lt: new Date() } },
        { revokedAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      ],
    },
  })
}

export async function validateAndRotateRefreshToken(
  token: string
): Promise<{ userId: string; valid: boolean }> {
  const payload = verifyRefreshToken(token)
  if (!payload) return { userId: '', valid: false }

  const storedTokens = await prisma.refreshToken.findMany({
    where: {
      userId:    payload.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
  })

  for (const record of storedTokens) {
    const match = await bcrypt.compare(token, record.tokenHash)
    if (match) {
      // Revoke old token — single-use rotation prevents refresh token reuse
      await prisma.refreshToken.update({
        where: { id: record.id },
        data:  { revokedAt: new Date() },
      })
      return { userId: payload.sub, valid: true }
    }
  }

  return { userId: '', valid: false }
}
