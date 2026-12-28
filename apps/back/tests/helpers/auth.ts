import request from 'supertest'
import type { createApp } from '../../src/app'

type App = ReturnType<typeof createApp>

export type TestUser = { id: string; name: string; username: string; email: string }

let counter = 0

// Cree un compte et renvoie un agent deja connecte (cookies conserves)
export async function createUserAgent(app: App, overrides: Partial<Omit<TestUser, 'id'>> = {}) {
  counter++
  const data = {
    name: `User ${counter}`,
    username: `user_${counter}`,
    email: `user${counter}@example.com`,
    password: 'Kwhbfc6%?dfY',
    ...overrides,
  }
  const agent = request.agent(app)
  const res = await agent.post('/api/auth/register').send(data)
  if (res.status !== 201) {
    throw new Error(
      `createUserAgent: register a echoue (${res.status}) ${JSON.stringify(res.body)}`,
    )
  }
  return { agent, user: res.body.user as TestUser }
}
