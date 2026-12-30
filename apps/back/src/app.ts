import express from 'express'
import { prisma } from './lib/prisma'
import { errorHandler, notFoundHandler } from './middlewares/error-handler'
import { authRouter } from './modules/auth/auth.routes'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { projectsRouter } from './modules/projects/project.routes'
import { tasksRouter } from './modules/tasks/task.routes'
import { dashboardRouter } from './modules/dashboard/dashboard.routes'

export function createApp() {
  const app = express()

  app.use(helmet())
  app.use(express.json())
  app.use(cookieParser())

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      res.json({ status: 'ok', database: 'up' })
    } catch {
      res.status(503).json({ status: 'error', database: 'down' })
    }
  })

  app.use('/api/auth', authRouter)
  app.use('/api/projects', projectsRouter)
  app.use('/api/tasks', tasksRouter)
  app.use('/api/dashboard', dashboardRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
