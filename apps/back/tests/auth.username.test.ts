import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { resetDb } from './helpers/db'

const app = createApp()
const account = {
  name: 'Kevin',
  username: 'kevin_m',
  email: 'kevin@example.com',
  password: 'Kwhbfc6%?dfY',
}
const usernameTaken = { error: { code: 'USERNAME_TAKEN', message: 'Ce pseudo est deja utilise' } }

const register = (body: object) => request(app).post('/api/auth/register').send(body)

describe('Pseudo (username)', () => {
  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('INT-AUTH-38 : le pseudo est normalise et renvoye a l inscription', async () => {
    const res = await register({ ...account, username: '  Kevin_M ' })

    expect(res.status).toBe(201)
    expect(res.body.user.username).toBe('kevin_m')
  })

  it('INT-AUTH-39 : pseudo deja pris -> 409 USERNAME_TAKEN', async () => {
    await register(account)

    const res = await register({ ...account, email: 'other@example.com' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual(usernameTaken)
    expect(await prisma.user.count()).toBe(1)
  })

  it('INT-AUTH-40 : pseudo pris avec une casse differente -> 409 USERNAME_TAKEN', async () => {
    await register(account)

    const res = await register({ ...account, username: 'KEVIN_M', email: 'other@example.com' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual(usernameTaken)
  })

  it('INT-AUTH-41 : PATCH /me change le pseudo -> 200', async () => {
    const agent = request.agent(app)
    await agent.post('/api/auth/register').send(account)

    const res = await agent.patch('/api/auth/me').send({ username: 'kevin_new' })

    expect(res.status).toBe(200)
    expect(res.body.user.username).toBe('kevin_new')
  })

  it("INT-AUTH-42 : PATCH /me avec le pseudo d'un autre -> 409 USERNAME_TAKEN", async () => {
    await register({ ...account, username: 'taken_user', email: 'taken@example.com' })
    const agent = request.agent(app)
    await agent.post('/api/auth/register').send(account)

    const res = await agent
      .patch('/api/auth/me')
      .send({ email: account.email, username: 'taken_user' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual(usernameTaken)
  })

  it('SEC-AUTH-27 : deux inscriptions simultanees avec le meme pseudo -> une seule reussit', async () => {
    const [a, b] = await Promise.all([
      register({ ...account, email: 'a@example.com' }),
      register({ ...account, email: 'b@example.com' }),
    ])

    expect([a.status, b.status].sort()).toEqual([201, 409])
    expect(await prisma.user.count()).toBe(1)
  })
})
