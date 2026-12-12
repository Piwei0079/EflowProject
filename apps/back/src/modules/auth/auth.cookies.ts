import type { Response } from 'express'
import { ACCESS_TOKEN_TTL_SECONDS } from '../../lib/jwt'

const isProd = process.env.NODE_ENV === 'production'

export function setAccessCookie(res: Response, token: string) {
  res.cookie('access_token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  })
}
