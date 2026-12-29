import type { CreateTaskInput, TaskStatus } from '@eflowproject/shared'
import type { Prisma } from '../../generated/prisma/client'
import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'
import { toDateOnly, todayUtc } from '../../lib/dates'

export const taskNotFound = () => new AppError(404, 'TASK_NOT_FOUND', 'Tache introuvable')
const assigneeNotMember = () =>
  new AppError(400, 'ASSIGNEE_NOT_MEMBER', 'Le responsable doit etre membre du projet')

// Jamais l'email (meme regle que les membres)
const userSelect = { select: { id: true, name: true, username: true } } as const

export const taskInclude = {
  project: { select: { id: true, name: true } },
  creator: userSelect,
  assignee: userSelect,
} as const

type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>

// En retard = echeance strictement avant aujourd'hui, et pas terminee
export function isOverdue(dueDate: Date | null, status: TaskStatus, today: string) {
  return dueDate !== null && status !== 'DONE' && dueDate.toISOString().slice(0, 10) < today
}

export function toTask(row: TaskRow, today = todayUtc()) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: toDateOnly(row.dueDate),
    overdue: isOverdue(row.dueDate, row.status, today),
    project: row.project,
    creator: row.creator,
    assignee: row.assignee,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

// Echeance croissante, sans echeance a la fin, puis date de creation
export const taskOrderBy = [
  { dueDate: { sort: 'asc', nulls: 'last' } },
  { createdAt: 'asc' },
] satisfies Prisma.TaskOrderByWithRelationInput[]

export async function ensureAssigneeIsMember(projectId: string, assigneeId?: string | null) {
  if (!assigneeId) return
  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: assigneeId, projectId } },
    select: { userId: true },
  })
  if (!membership) throw assigneeNotMember()
}

export async function createTask(projectId: string, creatorId: string, input: CreateTaskInput) {
  await ensureAssigneeIsMember(projectId, input.assigneeId)

  const row = await prisma.task.create({
    data: {
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      status: input.status,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      assigneeId: input.assigneeId ?? null,
      // Viennent de l'URL et de la session, jamais du corps de la requete
      projectId,
      creatorId,
    },
    include: taskInclude,
  })
  return toTask(row)
}

export async function listProjectTasks(projectId: string) {
  const rows = await prisma.task.findMany({
    where: { projectId },
    include: taskInclude,
    orderBy: taskOrderBy,
  })
  const today = todayUtc()
  return rows.map((row) => toTask(row, today))
}

export async function getTask(projectId: string, taskId: string) {
  // Filtrer sur l'id ET le projet : une tache d'un autre projet est introuvable (anti-IDOR)
  const row = await prisma.task.findFirst({
    where: { id: taskId, projectId },
    include: taskInclude,
  })
  if (!row) throw taskNotFound()
  return toTask(row)
}
