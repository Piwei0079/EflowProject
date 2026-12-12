import bcrypt from 'bcryptjs'
import type { LoginInput, RegisterInput } from '@eflowproject/shared'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'

const BCRYPT_ROUNDS = 12

export const publicUserSelect = { id: true, name: true, email: true, createdAt: true } as const

export async function registerUser(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS)

  try {
    return await prisma.user.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: publicUserSelect,
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'EMAIL_TAKEN', 'Un compte existe deja avec cette adresse e-mail')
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
