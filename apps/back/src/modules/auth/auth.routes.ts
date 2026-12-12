import { Router } from 'express'
import { validate } from '../../middlewares/validate'
import { loginSchema, registerSchema } from '@eflowproject/shared'
import { signAccessToken } from '../../lib/jwt'
import { setAccessCookie } from './auth.cookies'
import { loginUser, registerUser, getMe } from './auth.service'
import { requireAuth } from '../../middlewares/requires-auth'

export const authRouter = Router()

authRouter.post('/register', validate(registerSchema), async (req, res) => {
  const user = await registerUser(req.body)
  setAccessCookie(res, signAccessToken(user.id))
  res.status(201).json({ user })
})

authRouter.post('/login', validate(loginSchema), async (req, res) => {
  const user = await loginUser(req.body)
  setAccessCookie(res, signAccessToken(user.id))
  res.status(200).json({ user })
})

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await getMe(req.userId!)
  res.json({ user })
})
