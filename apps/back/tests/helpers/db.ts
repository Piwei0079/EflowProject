import { prisma } from '../../src/lib/prisma'

export async function resetDb() {
  await prisma.$executeRaw`TRUNCATE TABLE "Task", "ProjectMember", "Project", "User" CASCADE`
}
