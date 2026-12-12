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

const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password })

const failLogins = async (count: number, email = account.email) => {
  for (let i = 0; i < count; i++) {
    await login(email, 'WrongPass123!')
  }
}

describe('Limitation des tentatives et en-tetes de securite', () => {
  beforeEach(async () => {
    await resetDb()
    await request(app).post('/api/auth/register').send(account)
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('SEC-AUTH-20 : 6e tentative echouee -> 429 TOO_MANY_REQUESTS avec Retry-After', async () => {
    await failLogins(5)

    const res = await login(account.email, 'WrongPass123!')

    expect(res.status).toBe(429)
    expect(res.body).toEqual({
      error: { code: 'TOO_MANY_REQUESTS', message: 'Trop de tentatives, reessayez plus tard' },
    })
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('SEC-AUTH-21 : une fois bloque, meme le bon mot de passe est refuse', async () => {
    await failLogins(5)

    const res = await login(account.email, account.password)

    expect(res.status).toBe(429)
  })

  it("SEC-AUTH-22 : le blocage d'un email ne bloque pas les autres emails", async () => {
    await failLogins(5)

    const res = await login('someone.else@example.com', 'WrongPass123!')

    expect(res.status).toBe(401)
  })

  it("SEC-AUTH-23 : les variantes de casse de l'email partagent le meme compteur", async () => {
    await failLogins(3, 'kevin@example.com')
    await failLogins(2, 'KEVIN@Example.com')

    const res = await login('Kevin@EXAMPLE.com', account.password)

    expect(res.status).toBe(429)
  })

  it('SEC-AUTH-24 : les connexions reussies ne comptent pas dans la limite', async () => {
    for (let i = 0; i < 7; i++) {
      expect((await login(account.email, account.password)).status).toBe(200)
    }
  })

  it('SEC-AUTH-25 : 11e inscription depuis la meme IP -> 429', async () => {
    // beforeEach a deja fait 1 inscription
    for (let i = 1; i < 10; i++) {
      await request(app)
        .post('/api/auth/register')
        .send({ ...account, username: `user${i}`, email: `user${i}@example.com` })
    }

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, username: 'user11', email: 'user11@example.com' })

    expect(res.status).toBe(429)
  })

  it('SEC-AUTH-26 : helmet retire X-Powered-By et ajoute nosniff', async () => {
    const res = await request(app).get('/api/health')

    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })
})
