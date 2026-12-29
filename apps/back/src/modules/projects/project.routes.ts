import { Router } from 'express'
import type { Request } from 'express'
import {
  createProjectSchema,
  updateProjectSchema,
  addMemberSchema,
  updateMemberRoleSchema,
} from '@eflowproject/shared'
import { requireAuth } from '../../middlewares/requires-auth'
import { validate } from '../../middlewares/validate'
import { createProject, listMyProjects } from './project.service'
import { requireProjectRole, forbidden } from '../../middlewares/require-project-role'
import { getProjectDetail, updateProject, deleteProject } from './project.service'
import {
  addMember,
  listMembers,
  memberNotFound,
  removeMember,
  updateMemberRole,
} from './project-member.service'
import { projectTasksRouter } from '../tasks/task.routes'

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

// Meme probleme de typage que pour projectId : on verifie que :userId est une chaine
function targetUserId(req: Request) {
  const { userId } = req.params
  if (typeof userId !== 'string') throw memberNotFound()
  return userId
}

projectsRouter.get(
  '/:projectId/members',
  requireProjectRole('ADMIN', 'MEMBER'),
  async (req, res) => {
    const members = await listMembers(req.projectId!)
    res.json({ members })
  },
)

projectsRouter.post(
  '/:projectId/members',
  requireProjectRole('ADMIN'),
  validate(addMemberSchema),
  async (req, res) => {
    const member = await addMember(req.projectId!, req.body)
    res.status(201).json({ member })
  },
)

projectsRouter.patch(
  '/:projectId/members/:userId',
  requireProjectRole('ADMIN'),
  validate(updateMemberRoleSchema),
  async (req, res) => {
    const member = await updateMemberRole(req.projectId!, targetUserId(req), req.body.role)
    res.json({ member })
  },
)

projectsRouter.delete(
  '/:projectId/members/:userId',
  requireProjectRole('ADMIN', 'MEMBER'),
  async (req, res) => {
    const userId = targetUserId(req)
    // Un MEMBER peut seulement se retirer lui-meme (quitter le projet)
    if (req.projectRole !== 'ADMIN' && userId !== req.userId) throw forbidden()

    await removeMember(req.projectId!, userId)
    res.status(204).end()
  },
)

// Taches d'un projet : /api/projects/:projectId/tasks (requireAuth deja applique plus haut)
projectsRouter.use('/:projectId/tasks', projectTasksRouter)
