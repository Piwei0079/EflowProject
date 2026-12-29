import type { RequestHandler } from 'express'
import type { ProjectRole } from '@eflowproject/shared'
import { AppError } from '../lib/errors'
import { prisma } from '../lib/prisma'

export const projectNotFound = () => new AppError(404, 'PROJECT_NOT_FOUND', 'Projet introuvable')
export const forbidden = () =>
  new AppError(403, 'FORBIDDEN', 'Action reservee aux administrateurs du projet')

// A placer APRES requireAuth. Verifie que l'utilisateur est membre du projet
// :projectId avec l'un des roles autorises, et expose son role dans req.projectRole.
export function requireProjectRole(...allowed: ProjectRole[]): RequestHandler {
  return async (req, _res, next) => {
    const { projectId } = req.params
    if (typeof projectId !== 'string') throw projectNotFound()

    const membership = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: req.userId!, projectId } },
      select: { role: true },
    })
    // Non-membre ou projet inexistant : meme reponse, on ne revele pas que le projet existe
    if (!membership) throw projectNotFound()

    if (!allowed.includes(membership.role)) {
      throw forbidden()
    }

    req.projectId = projectId
    req.projectRole = membership.role
    next()
  }
}
