import { Router } from 'express'
import { requireAuth } from '../../middlewares/requires-auth'
import { getDashboard } from './dashboard.service'

export const dashboardRouter = Router()

dashboardRouter.use(requireAuth)

dashboardRouter.get('/', async (req, res) => {
  res.json(await getDashboard(req.userId!))
})
