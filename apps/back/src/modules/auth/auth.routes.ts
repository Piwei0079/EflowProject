import { Router } from 'express'
import { validate } from '../../middlewares/validate'
import {
  loginSchema,
  registerSchema,
  changePasswordSchema,
  updateMeSchema,
} from '@eflowproject/shared'
import { signAccessToken } from '../../lib/jwt'
import { loginUser, registerUser, getMe, changePassword, updateMe } from './auth.service'
import { requireAuth } from '../../middlewares/requires-auth'
import { clearAuthCookies, setAccessCookie, setRefreshCookie, startSession } from './auth.cookies'
import { revokeRefreshToken, rotateRefreshToken } from './refresh-token.service'
import { loginLimiter, registerLimiter } from '../../middlewares/rate-limit'

export const authRouter = Router()

authRouter.post('/register', registerLimiter, validate(registerSchema), async (req, res) => {
  const user = await registerUser(req.body)
  await startSession(res, user.id)
  res.status(201).json({ user })
})

authRouter.post('/login', validate(loginSchema), loginLimiter, async (req, res) => {
  const user = await loginUser(req.body)
  await startSession(res, user.id)
  res.status(200).json({ user })
})

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await getMe(req.userId!)
  res.json({ user })
})

authRouter.post('/refresh', async (req, res) => {
  const { userId, token } = await rotateRefreshToken(req.cookies?.refresh_token)
  setAccessCookie(res, signAccessToken(userId))
  setRefreshCookie(res, token)
  res.status(204).end()
})

authRouter.post('/logout', async (req, res) => {
  await revokeRefreshToken(req.cookies?.refresh_token)
  clearAuthCookies(res)
  res.status(204).end()
})

authRouter.patch('/me', requireAuth, validate(updateMeSchema), async (req, res) => {
  const user = await updateMe(req.userId!, req.body)
  res.json({ user })
})

authRouter.patch('/me/password', requireAuth, validate(changePasswordSchema), async (req, res) => {
  await changePassword(req.userId!, req.body)
  // Toutes les sessions ont ete revoquees : on en ouvre une neuve pour cet appareil
  await startSession(res, req.userId!)
  res.status(204).end()
})
