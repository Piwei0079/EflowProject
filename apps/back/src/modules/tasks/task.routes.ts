import { Router } from 'express'
import type { Request } from 'express'
import { createTaskSchema, updateTaskSchema } from '@eflowproject/shared'
import { requireProjectRole } from '../../middlewares/require-project-role'
import { validate } from '../../middlewares/validate'
import {
  createTask,
  deleteTask,
  getTask,
  listProjectTasks,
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
  const tasks = await listProjectTasks(req.projectId!)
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
