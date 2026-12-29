import type { AddMemberInput, ProjectRole } from '@eflowproject/shared'
import { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'
import { memberSelect } from './project.service'

export const memberNotFound = () => new AppError(404, 'MEMBER_NOT_FOUND', 'Membre introuvable')

const lastAdmin = () =>
  new AppError(409, 'LAST_ADMIN', 'Un projet doit garder au moins un administrateur')

const memberOrder = [{ role: 'asc' as const }, { user: { name: 'asc' as const } }]

export async function listMembers(projectId: string) {
  return prisma.projectMember.findMany({
    where: { projectId },
    select: memberSelect,
    orderBy: memberOrder,
  })
}

export async function addMember(projectId: string, { username, role }: AddMemberInput) {
  const user = await prisma.user.findUnique({ where: { username }, select: { id: true } })
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Aucun utilisateur avec ce pseudo')

  try {
    return await prisma.projectMember.create({
      data: { projectId, userId: user.id, role },
      select: memberSelect,
    })
  } catch (err) {
    // La cle primaire (userId, projectId) garantit qu'on ne peut pas etre membre deux fois
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'ALREADY_MEMBER', 'Cet utilisateur est deja membre du projet')
    }
    throw err
  }
}

// Verrouille les lignes ADMIN du projet jusqu'a la fin de la transaction :
// deux retrogradations simultanees ne peuvent pas laisser le projet sans admin
async function lockAdmins(tx: Prisma.TransactionClient, projectId: string) {
  await tx.$queryRaw`
    SELECT "userId" FROM "ProjectMember"
    WHERE "projectId" = ${projectId} AND "role" = 'ADMIN'
    FOR UPDATE`
}

async function ensureNotLastAdmin(tx: Prisma.TransactionClient, projectId: string) {
  const admins = await tx.projectMember.count({ where: { projectId, role: 'ADMIN' } })
  if (admins <= 1) throw lastAdmin()
}

async function findMember(tx: Prisma.TransactionClient, projectId: string, userId: string) {
  const member = await tx.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId } },
    select: { role: true },
  })
  if (!member) throw memberNotFound()
  return member
}

export async function updateMemberRole(projectId: string, userId: string, role: ProjectRole) {
  return prisma.$transaction(async (tx) => {
    await lockAdmins(tx, projectId)
    const member = await findMember(tx, projectId, userId)
    if (member.role === 'ADMIN' && role === 'MEMBER') await ensureNotLastAdmin(tx, projectId)

    return tx.projectMember.update({
      where: { userId_projectId: { userId, projectId } },
      data: { role },
      select: memberSelect,
    })
  })
}

export async function removeMember(projectId: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    await lockAdmins(tx, projectId)
    const member = await findMember(tx, projectId, userId)
    if (member.role === 'ADMIN') await ensureNotLastAdmin(tx, projectId)

    // Ses taches dans CE projet deviennent non assignees ; celles qu'il a creees restent
    await tx.task.updateMany({
      where: { projectId, assigneeId: userId },
      data: { assigneeId: null },
    })
    await tx.projectMember.delete({ where: { userId_projectId: { userId, projectId } } })
  })
}
