import { createHash, randomBytes } from 'node:crypto'
import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'

export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60

// Token aleatoire de 256 bits : un sha256 suffit (pas besoin de bcrypt, impossible a deviner)
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

const invalidRefreshToken = () =>
  new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session expiree, veuillez vous reconnecter')

export async function createRefreshToken(userId: string) {
  const token = randomBytes(32).toString('base64url')
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    },
  })
  return token
}

export async function rotateRefreshToken(token: unknown) {
  if (typeof token !== 'string' || token === '') throw invalidRefreshToken()

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(token) } })
  if (!stored || stored.expiresAt < new Date()) throw invalidRefreshToken()

  // Revocation atomique : si deux requetes envoient le meme token, une seule gagne
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date(), rotated: true },
  })

  if (count === 0) {
    // Deja remplace par une rotation et rejoue : vol probable -> on coupe toutes les sessions
    // (revoque par logout ou changement de mot de passe : simple 401)
    if (stored.rotated) await revokeAllRefreshTokens(stored.userId)
    throw invalidRefreshToken()
  }

  return { userId: stored.userId, token: await createRefreshToken(stored.userId) }
}

export async function revokeRefreshToken(token: unknown) {
  if (typeof token !== 'string' || token === '') return
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

export async function revokeAllRefreshTokens(userId: string) {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}
