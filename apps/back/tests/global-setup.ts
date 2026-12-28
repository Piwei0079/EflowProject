import { execSync } from 'node:child_process'
import { loadEnv } from 'vite'

export default function setup() {
  const env = loadEnv('test', process.cwd(), '')

  // Garde-fou : on refuse de lancer les tests ailleurs que sur une base de test
  if (!env.DATABASE_URL?.includes('_test')) {
    throw new Error(`Les Tests doivent utiliser une base *_test (recu : ${env.DATABASE_URL})`)
  }

  execSync('npx prisma migrate reset --force', {
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
}
