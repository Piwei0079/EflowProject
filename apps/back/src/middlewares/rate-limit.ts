import { ipKeyGenerator, MemoryStore, rateLimit } from 'express-rate-limit'
import { AppError } from '../lib/errors'

const loginStore = new MemoryStore()
const registerStore = new MemoryStore()

const tooManyRequests = () =>
  new AppError(429, 'TOO_MANY_REQUESTS', 'Trop de tentatives, reessayez plus tard')

// 5 echecs / 15 min par couple IP + email (les connexions reussies ne comptent pas)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: loginStore,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}:${req.body.email}`,
  handler: (_req, _res, next) => next(tooManyRequests()),
})

// 10 inscriptions / heure par IP
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  store: registerStore,
  handler: (_req, _res, next) => next(tooManyRequests()),
})

// Pour les tests : repart de zero entre chaque test
export async function resetRateLimits() {
  await Promise.all([loginStore.resetAll(), registerStore.resetAll()])
}
