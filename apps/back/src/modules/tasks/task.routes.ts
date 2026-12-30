import { Router } from 'express'
import type { Request } from 'express'
import { createTaskSchema, taskQuerySchema, updateTaskSchema } from '@eflowproject/shared'
import { requireAuth } from '../../middlewares/requires-auth'
import { requireProjectRole } from '../../middlewares/require-project-role'
import { parseOrThrow, validate } from '../../middlewares/validate'
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  taskNotFound,
  updateTask,
} from './task.service'
// mergeParams : pour lire :projectId, defini dans le routeur parent (projets)
export const projectTasksRouter = Router({ mergeParams: true })

function taskIdParam(req: Request) {
  const { taskId } = req.params
  if (typeof taskId !== 'string') throw taskNotFound()
  return taskId
}

projectTasksRouter.get('/', requireProjectRole('ADMIN', 'MEMBER'), async (req, res) => {
  const query = parseOrThrow(taskQuerySchema, req.query)
  // Le projet de l'URL l'emporte sur un eventuel ?projectId=
  const tasks = await listTasks(req.userId!, { ...query, projectId: req.projectId! })
  res.json({ tasks })
})

projectTasksRouter.post(
  '/',
  requireProjectRole('ADMIN', 'MEMBER'),
  validate(createTaskSchema),
  async (req, res) => {
    const task = await createTask(req.projectId!, req.userId!, req.body)
    res.status(201).json({ task })
  },
)

projectTasksRouter.get('/:taskId', requireProjectRole('ADMIN', 'MEMBER'), async (req, res) => {
  const task = await getTask(req.projectId!, taskIdParam(req))
  res.json({ task })
})

projectTasksRouter.patch(
  '/:taskId',
  requireProjectRole('ADMIN', 'MEMBER'),
  validate(updateTaskSchema),
  async (req, res) => {
    const task = await updateTask(req.projectId!, taskIdParam(req), req.body)
    res.json({ task })
  },
)

// Tout membre passe ce middleware : la regle "ADMIN ou createur" est verifiee dans le service
projectTasksRouter.delete('/:taskId', requireProjectRole('ADMIN', 'MEMBER'), async (req, res) => {
  await deleteTask(req.projectId!, taskIdParam(req), req.userId!, req.projectRole!)
  res.status(204).end()
})

// GET /api/tasks : les taches de tous mes projets, avec filtres
export const tasksRouter = Router()

tasksRouter.use(requireAuth)

tasksRouter.get('/', async (req, res) => {
  const query = parseOrThrow(taskQuerySchema, req.query)
  const tasks = await listTasks(req.userId!, query)
  res.json({ tasks })
})
