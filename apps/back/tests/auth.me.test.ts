import jwt from 'jsonwebtoken'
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
const SECRET = process.env.JWT_ACCESS_SECRET!
const unauthenticated = {
  error: { code: 'UNAUTHENTICATED', message: 'Authentification requise' },
}

const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url')
const meWithToken = (token: string) =>
  request(app).get('/api/auth/me').set('Cookie', `access_token=${token}`)

describe('GET /api/auth/me', () => {
  let userId: string

  beforeEach(async () => {
    await resetDb()
    const res = await request(app).post('/api/auth/register').send(account)
    userId = res.body.user.id
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Cas nominaux ----------

  it("INT-AUTH-19 : renvoie 200 et l'utilisateur connecte apres login", async () => {
    const agent = request.agent(app)
    await agent.post('/api/auth/login').send({ email: account.email, password: account.password })

    const res = await agent.get('/api/auth/me')

    expect(res.status).toBe(200)
    expect(res.body.user).toEqual({
      id: userId,
      name: 'Kevin',
      username: 'kevin_m',
      email: 'kevin@example.com',
      createdAt: expect.any(String),
    })
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
  })

  // ---------- Cas d'erreur ----------

  it('INT-AUTH-20 : sans cookie -> 401 UNAUTHENTICATED', async () => {
    const res = await request(app).get('/api/auth/me')

    expect(res.status).toBe(401)
    expect(res.body).toEqual(unauthenticated)
  })

  it('INT-AUTH-21 : token valide mais compte supprime -> 401', async () => {
    const token = jwt.sign({}, SECRET, { subject: userId, expiresIn: 900 })
    await prisma.user.delete({ where: { id: userId } })

    const res = await meWithToken(token)

    expect(res.status).toBe(401)
    expect(res.body).toEqual(unauthenticated)
  })

  // ---------- Securite ----------

  it('SEC-AUTH-07 : token qui n est pas un JWT -> 401', async () => {
    const res = await meWithToken('not-a-jwt')

    expect(res.status).toBe(401)
    expect(res.body).toEqual(unauthenticated)
  })

  it('SEC-AUTH-08 : token signe avec un autre secret -> 401', async () => {
    const token = jwt.sign({}, 'another-secret-that-is-long-enough-1234567890', {
      subject: userId,
      expiresIn: 900,
    })

    const res = await meWithToken(token)

    expect(res.status).toBe(401)
  })

  it('SEC-AUTH-09 : token avec alg none (sans signature) -> 401', async () => {
    const now = Math.floor(Date.now() / 1000)
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: userId, iat: now, exp: now + 900 })}.`

    const res = await meWithToken(token)

    expect(res.status).toBe(401)
  })

  it('SEC-AUTH-28 : token bien signe mais sans sub (identifiant) -> 401', async () => {
    // Signature valide, mais aucun utilisateur designe : le serveur ne doit pas l'accepter
    const token = jwt.sign({}, SECRET, { algorithm: 'HS256', expiresIn: 900 })

    const res = await meWithToken(token)

    expect(res.status).toBe(401)
    expect(res.body).toEqual(unauthenticated)
  })

  it('SEC-AUTH-10 : token expire -> 401', async () => {
    const token = jwt.sign({}, SECRET, { subject: userId, expiresIn: -10 })

    const res = await meWithToken(token)

    expect(res.status).toBe(401)
  })

  it('SEC-AUTH-11 : payload modifie (sub change) avec la signature d origine -> 401', async () => {
    const valid = jwt.sign({}, SECRET, { subject: userId, expiresIn: 900 })
    const [header, , signature] = valid.split('.')
    const now = Math.floor(Date.now() / 1000)
    const forged = `${header}.${b64({ sub: 'someone-else', iat: now, exp: now + 900 })}.${signature}`

    const res = await meWithToken(forged)

    expect(res.status).toBe(401)
  })
})
