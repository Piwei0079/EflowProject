import bcrypt from 'bcryptjs'
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateMeInput,
} from '@eflowproject/shared'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'

// const BCRYPT_ROUNDS = 12
// 12 tours en production. Seulement en test (NODE_ENV=test, fixe par Vitest),
// BCRYPT_ROUNDS peut baisser le cout pour accelerer la suite
export function bcryptRounds(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV === 'test' && env.BCRYPT_ROUNDS) return Number(env.BCRYPT_ROUNDS)
  return 12
}

const BCRYPT_ROUNDS = bcryptRounds()

export const publicUserSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  createdAt: true,
} as const

const emailTaken = () =>
  new AppError(409, 'EMAIL_TAKEN', 'Un compte existe deja avec cette adresse e-mail')

const usernameTaken = () => new AppError(409, 'USERNAME_TAKEN', 'Ce pseudo est deja utilise')

// P2002 = une contrainte unique a saute, mais laquelle ? On regarde si c'est l'email.
async function uniqueConflict(email: string | undefined, userId?: string) {
  if (email) {
    const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (owner && owner.id !== userId) return emailTaken()
  }
  return usernameTaken()
}

export async function registerUser(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS)

  try {
    return await prisma.user.create({
      data: { name: input.name, username: input.username, email: input.email, passwordHash },
      select: publicUserSelect,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw await uniqueConflict(input.email)
    }
    throw err
  }
}

// Hash factice : bcrypt tourne meme si l'email n'existe pas,
// sinon le temps de reponse revele quels emails ont un compte

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', BCRYPT_ROUNDS)

export async function loginUser({ email, password }: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { ...publicUserSelect, passwordHash: true },
  })

  const passwordOK = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !passwordOK) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email ou mot de passe incorrect')
  }

  const { passwordHash: _passwordHash, ...publicUser } = user
  return publicUser
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  })
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentification requise')
  }
  return user
}

export async function updateMe(userId: string, input: UpdateMeInput) {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data: { name: input.name, username: input.username, email: input.email },
      select: publicUserSelect,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') throw await uniqueConflict(input.email, userId)
      if (err.code === 'P2025') {
        throw new AppError(401, 'UNAUTHENTICATED', 'Authentification requise')
      }
    }
    throw err
  }
}

export async function changePassword(
  userId: string,
  { currentPassword, newPassword }: ChangePasswordInput,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  })
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentification requise')
  }

  const currentOk = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!currentOk) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Mot de passe actuel incorrect')
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)

  // Tout ou rien : nouveau mot de passe + revocation de toutes les sessions
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ])
}
