import jwt from 'jsonwebtoken'

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60

const secret = process.env.JWT_ACCESS_SECRET
if (!secret || secret.length < 32) {
  throw new Error('JWT_ACCESS_SECRET absent ou trop court (32 chars min)')
}
const SECRET: string = secret

export function signAccessToken(userId: string): string {
  return jwt.sign({}, SECRET, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  })
}

export function verifyAccessToken(token: string): { userId: string } {
  const payload = jwt.verify(token, SECRET, { algorithms: ['HS256'] })
  if (typeof payload === 'string' || !payload.sub) {
    throw new Error('Invalid token payload')
  }

  return { userId: payload.sub }
}
