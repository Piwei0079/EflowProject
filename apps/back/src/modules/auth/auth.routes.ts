import { Router } from 'express'
import { validate } from '../../middlewares/validate'
import { loginSchema, registerSchema } from '@eflowproject/shared'
import { signAccessToken } from '../../lib/jwt'
import { setAccessCookie } from './auth.cookies'
import { loginUser, registerUser } from './auth.service'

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
