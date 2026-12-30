import { AppError } from '../../lib/errors'
import { prisma } from '../../lib/prisma'
import { toDateOnly, todayUtc } from '../../lib/dates'
import type {
  CreateTaskInput,
  ProjectRole,
  TaskStatus,
  UpdateTaskInput,
} from '@eflowproject/shared'
import { Prisma } from '../../generated/prisma/client'
import type { TaskQuery } from '@eflowproject/shared'
import { buildTaskWhere } from './task-query'

export const taskNotFound = () => new AppError(404, 'TASK_NOT_FOUND', 'Tache introuvable')
const assigneeNotMember = () =>
  new AppError(400, 'ASSIGNEE_NOT_MEMBER', 'Le responsable doit etre membre du projet')
const cannotDeleteTask = () =>
  new AppError(403, 'FORBIDDEN', 'Seul un administrateur ou le createur peut supprimer cette tache')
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

export async function listTasks(userId: string, query: TaskQuery) {
  const today = todayUtc()
  const rows = await prisma.task.findMany({
    where: buildTaskWhere(userId, query, today),
    include: taskInclude,
    orderBy: taskOrderBy,
  })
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

export async function updateTask(projectId: string, taskId: string, input: UpdateTaskInput) {
  // undefined = ne pas toucher au responsable, null = le retirer (pas de verification)
  if (input.assigneeId !== undefined) await ensureAssigneeIsMember(projectId, input.assigneeId)

  try {
    const row = await prisma.task.update({
      // id ET projectId : on ne modifie pas une tache d'un autre projet (anti-IDOR)
      where: { id: taskId, projectId },
      data: {
        title: input.title,
        description: input.description,
        priority: input.priority,
        status: input.status,
        // undefined = ne pas toucher, null = effacer, sinon nouvelle date
        dueDate: input.dueDate === undefined ? undefined : input.dueDate && new Date(input.dueDate),
        assigneeId: input.assigneeId,
      },
      include: taskInclude,
    })
    return toTask(row)
  } catch (err) {
    // P2025 : aucune ligne ne correspond (tache inexistante ou d'un autre projet)
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      throw taskNotFound()
    }
    throw err
  }
}

export async function deleteTask(
  projectId: string,
  taskId: string,
  userId: string,
  role: ProjectRole,
) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, projectId },
    select: { creatorId: true },
  })
  if (!task) throw taskNotFound()
  if (role !== 'ADMIN' && task.creatorId !== userId) throw cannotDeleteTask()

  // deleteMany : pas d'erreur si la tache a ete supprimee entre-temps par quelqu'un d'autre
  await prisma.task.deleteMany({ where: { id: taskId, projectId } })
}
