import type { CreateProjectInput, ProjectRole, UpdateProjectInput } from '@eflowproject/shared'
import { prisma } from '../../lib/prisma'

type TaskCounts = { TODO: number; IN_PROGRESS: number; DONE: number }

const emptyCounts = (): TaskCounts => ({ TODO: 0, IN_PROGRESS: 0, DONE: 0 })

// Prisma renvoie un Date pour une colonne @db.Date : le contrat veut "AAAA-MM-JJ"
const toDateOnly = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null)

// Une seule requete pour compter les taches de plusieurs projets, par statut
async function countTasksByProject(projectIds: string[]) {
  const rows = await prisma.task.groupBy({
    by: ['projectId', 'status'],
    where: { projectId: { in: projectIds } },
    _count: { _all: true },
  })
  const counts = new Map<string, TaskCounts>()
  for (const row of rows) {
    const current = counts.get(row.projectId) ?? emptyCounts()
    current[row.status] = row._count._all
    counts.set(row.projectId, current)
  }
  return counts
}

// Jamais l'email des membres (voir le contrat)
export const memberSelect = {
  role: true,
  joinedAt: true,
  user: { select: { id: true, name: true, username: true } },
} as const

export async function getProjectDetail(projectId: string, myRole: ProjectRole) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      members: { select: memberSelect, orderBy: [{ role: 'asc' }, { user: { name: 'asc' } }] },
    },
  })
  const counts = await countTasksByProject([project.id])

  return {
    id: project.id,
    name: project.name,
    description: project.description,
    endDate: toDateOnly(project.endDate),
    myRole,
    members: project.members,
    taskCounts: counts.get(project.id) ?? emptyCounts(),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  }
}

export async function listMyProjects(userId: string) {
  const memberships = await prisma.projectMember.findMany({
    where: { userId },
    select: { role: true, project: { include: { _count: { select: { members: true } } } } },
    orderBy: { project: { updatedAt: 'desc' } },
  })
  const counts = await countTasksByProject(memberships.map((m) => m.project.id))

  return memberships.map(({ role, project }) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    endDate: toDateOnly(project.endDate),
    myRole: role,
    memberCount: project._count.members,
    taskCounts: counts.get(project.id) ?? emptyCounts(),
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  }))
}

export async function createProject(userId: string, input: CreateProjectInput) {
  // Creation imbriquee : le projet ET son premier membre (ADMIN) dans la meme transaction
  const project = await prisma.project.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      endDate: input.endDate ? new Date(input.endDate) : null,
      members: { create: { userId, role: 'ADMIN' } },
    },
    select: { id: true },
  })
  return getProjectDetail(project.id, 'ADMIN')
}

export async function updateProject(projectId: string, input: UpdateProjectInput) {
  await prisma.project.update({
    where: { id: projectId },
    data: {
      name: input.name,
      description: input.description,
      // undefined = ne pas toucher, null = effacer, sinon nouvelle date
      endDate: input.endDate === undefined ? undefined : input.endDate && new Date(input.endDate),
    },
  })
  return getProjectDetail(projectId, 'ADMIN')
}

export async function deleteProject(projectId: string) {
  // Les membres et les taches sont supprimes en cascade (onDelete: Cascade dans le schema)
  await prisma.project.delete({ where: { id: projectId } })
}
