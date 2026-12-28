import { Router } from 'express'
import { createProjectSchema, updateProjectSchema } from '@eflowproject/shared'
import { requireAuth } from '../../middlewares/requires-auth'
import { validate } from '../../middlewares/validate'
import { createProject, listMyProjects } from './project.service'
import { requireProjectRole } from '../../middlewares/require-project-role'
import { getProjectDetail, updateProject, deleteProject } from './project.service'

export const projectsRouter = Router()

// Toutes les routes projets exigent d'etre connecte
projectsRouter.use(requireAuth)

projectsRouter.get('/', async (req, res) => {
  const projects = await listMyProjects(req.userId!)
  res.json({ projects })
})

projectsRouter.post('/', validate(createProjectSchema), async (req, res) => {
  const project = await createProject(req.userId!, req.body)
  res.status(201).json({ project })
})

projectsRouter.get('/:projectId', requireProjectRole('ADMIN', 'MEMBER'), async (req, res) => {
  const project = await getProjectDetail(req.projectId!, req.projectRole!)
  res.json({ project })
})
projectsRouter.patch(
  '/:projectId',
  requireProjectRole('ADMIN'),
  validate(updateProjectSchema),
  async (req, res) => {
    const project = await updateProject(req.projectId!, req.body)
    res.json({ project })
  },
)

projectsRouter.delete('/:projectId', requireProjectRole('ADMIN'), async (req, res) => {
  await deleteProject(req.projectId!)
  res.status(204).end()
})
