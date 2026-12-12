import type { Response } from 'express'
import { ACCESS_TOKEN_TTL_SECONDS, signAccessToken } from '../../lib/jwt'
import { createRefreshToken, REFRESH_TOKEN_TTL_SECONDS } from './refresh-token.service'

const isProd = process.env.NODE_ENV === 'production'
const baseOptions = { httpOnly: true, secure: isProd, sameSite: 'lax' as const }

export function setAccessCookie(res: Response, token: string) {
  res.cookie('access_token', token, {
    ...baseOptions,
    path: '/api',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  })
}

export function setRefreshCookie(res: Response, token: string) {
  res.cookie('refresh_token', token, {
    ...baseOptions,
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  })
}

export async function startSession(res: Response, userId: string) {
  setAccessCookie(res, signAccessToken(userId))
  setRefreshCookie(res, await createRefreshToken(userId))
}

export function clearAuthCookies(res: Response) {
  res.clearCookie('access_token', { ...baseOptions, path: '/api' })
  res.clearCookie('refresh_token', { ...baseOptions, path: '/api/auth' })
}
