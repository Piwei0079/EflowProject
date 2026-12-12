import type { NextFunction, Request, Response } from 'express'
import { AppError } from '../lib/errors'
import { verifyAccessToken } from '../lib/jwt'

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.access_token
  if (typeof token !== 'string' || token === '') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentification requise')
  }

  try {
    req.userId = verifyAccessToken(token).userId
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentification requise')
  }

  next()
}
