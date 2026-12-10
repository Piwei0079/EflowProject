import { Router } from 'express'
import { registerSchema } from '@eflowproject/shared'
import { validate } from '../../middlewares/validate'
import { registerUser } from './auth.service'

export const authRouter = Router()

authRouter.post('/register', validate(registerSchema), async (req, res) => {
  const user = await registerUser(req.body)
  res.status(201).json({ user })
})
