import type { TaskQuery } from '@eflowproject/shared'
import type { Prisma } from '../../generated/prisma/client'

// Prisma n'echappe pas les jokers SQL de LIKE : sans ca, ?q=% renvoie toutes les taches
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&')

function assigneeFilter(userId: string, assigneeId: string) {
  if (assigneeId === 'me') return userId
  if (assigneeId === 'none') return null
  return assigneeId
}

// Traduit les filtres de l'URL en condition Prisma. Chaque filtre ajoute une condition (ET logique).
export function buildTaskWhere(
  userId: string,
  query: TaskQuery,
  today: string,
): Prisma.TaskWhereInput {
  const filters: Prisma.TaskWhereInput[] = [
    // Toujours limite aux projets dont l'utilisateur est membre
    { project: { members: { some: { userId } } } },
  ]

  if (query.projectId) filters.push({ projectId: query.projectId })
  if (query.status) filters.push({ status: query.status })
  if (query.priority) filters.push({ priority: query.priority })
  if (query.assigneeId) filters.push({ assigneeId: assigneeFilter(userId, query.assigneeId) })
  // gte / lte excluent automatiquement les taches sans echeance
  if (query.dueAfter) filters.push({ dueDate: { gte: new Date(query.dueAfter) } })
  if (query.dueBefore) filters.push({ dueDate: { lte: new Date(query.dueBefore) } })

  if (query.overdue === true) {
    filters.push({ dueDate: { lt: new Date(today) }, status: { not: 'DONE' } })
  }
  if (query.overdue === false) {
    // Pas de NOT(...) ici : en SQL, NOT sur une echeance NULL donne NULL et exclurait
    // les taches sans echeance, qui ne sont pourtant pas en retard
    filters.push({
      OR: [{ dueDate: null }, { dueDate: { gte: new Date(today) } }, { status: 'DONE' }],
    })
  }

  if (query.q) filters.push({ title: { contains: escapeLike(query.q), mode: 'insensitive' } })

  return { AND: filters }
}
