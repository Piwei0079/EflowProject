import type { Prisma } from '../../generated/prisma/client'
import { addDays, todayUtc } from '../../lib/dates'
import { prisma } from '../../lib/prisma'
import { buildTaskWhere } from '../tasks/task-query'
import { taskInclude, taskOrderBy, toTask } from '../tasks/task.service'

const LIST_LIMIT = 5
const notDone: Prisma.TaskWhereInput = { status: { not: 'DONE' } }

// Le nombre total + les 5 premieres taches (le front affiche "voir tout" avec GET /api/tasks)
async function countAndList(where: Prisma.TaskWhereInput, today: string) {
  const [count, rows] = await Promise.all([
    prisma.task.count({ where }),
    prisma.task.findMany({ where, include: taskInclude, orderBy: taskOrderBy, take: LIST_LIMIT }),
  ])
  return { count, tasks: rows.map((row) => toTask(row, today)) }
}

export async function getDashboard(userId: string) {
  const today = todayUtc()
  // On reutilise les filtres de GET /api/tasks : meme perimetre (mes projets), memes regles
  const mine = buildTaskWhere(userId, {}, today)
  const assignedToMe = buildTaskWhere(userId, { assigneeId: 'me' }, today)
  const nextSevenDays = buildTaskWhere(
    userId,
    { dueAfter: today, dueBefore: addDays(today, 7) },
    today,
  )

  const [byStatus, assignedCount, overdue, dueSoon] = await Promise.all([
    prisma.task.groupBy({ by: ['status'], where: mine, _count: { _all: true } }),
    prisma.task.count({ where: { AND: [assignedToMe, notDone] } }),
    countAndList(buildTaskWhere(userId, { overdue: true }, today), today),
    countAndList({ AND: [nextSevenDays, notDone] }, today),
  ])

  const counts = { TODO: 0, IN_PROGRESS: 0, DONE: 0, total: 0 }
  for (const row of byStatus) {
    counts[row.status] = row._count._all
    counts.total += row._count._all
  }

  return { counts, assignedToMe: assignedCount, overdue, dueSoon }
}
