import { prisma } from '../../src/lib/prisma'
import { resetRateLimits } from '../../src/middlewares/rate-limit'

export async function resetDb() {
  await prisma.$executeRaw`TRUNCATE TABLE "RefreshToken", "Task", "ProjectMember", "Project", "User" CASCADE`
  await resetRateLimits()
}
