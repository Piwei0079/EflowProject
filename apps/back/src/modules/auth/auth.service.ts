import bcrypt from 'bcryptjs'
import type { RegisterInput } from '@eflowproject/shared'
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
      throw new AppError(409, 'EMAIL_TAKEN', 'Un compte existe déjà avec cette adresse e-mail')
    }
    throw err
  }
}
