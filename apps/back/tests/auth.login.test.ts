import bcrypt from 'bcryptjs'
import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { verifyAccessToken } from '../src/lib/jwt'
import { prisma } from '../src/lib/prisma'
import { resetDb } from './helpers/db'

const app = createApp()
const account = {
  name: 'Kevin',
  username: 'kevin_m',
  email: 'kevin@example.com',
  password: 'Kwhbfc6%?dfY',
}

const login = (body: unknown) =>
  request(app)
    .post('/api/auth/login')
    .send(body as object)

const getAccessCookie = (res: request.Response) => {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? [])
  return cookies.find((c) => c.startsWith('access_token='))
}

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await resetDb()
    await request(app).post('/api/auth/register').send(account)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Cas nominaux ----------

  it('INT-AUTH-11 : connecte et renvoie 200 avec les donnees publiques', async () => {
    const res = await login({ email: account.email, password: account.password })

    expect(res.status).toBe(200)
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Kevin',
      username: 'kevin_m',
      email: 'kevin@example.com',
      createdAt: expect.any(String),
    })
    expect(JSON.stringify(res.body)).not.toContain('passwordHash')
  })

  it('INT-AUTH-12 : pose le cookie access_token HttpOnly, SameSite=Lax, Path=/api, 15 min', async () => {
    const res = await login({ email: account.email, password: account.password })
    const cookie = getAccessCookie(res)

    expect(cookie).toBeDefined()
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/api')
    expect(cookie).toContain('Max-Age=900')
  })

  it("INT-AUTH-13 : le JWT est valide et contient l'id de l'utilisateur", async () => {
    const res = await login({ email: account.email, password: account.password })
    const token = getAccessCookie(res)!.split(';')[0].replace('access_token=', '')

    expect(verifyAccessToken(token)).toEqual({ userId: res.body.user.id })
  })

  it("INT-AUTH-14 : accepte l'email avec majuscules et espaces", async () => {
    const res = await login({ email: '  KEVIN@Example.com ', password: account.password })

    expect(res.status).toBe(200)
  })

  it('INT-AUTH-15 : le register pose aussi le cookie access_token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, username: 'other_user', email: 'other@example.com' })

    expect(res.status).toBe(201)
    expect(getAccessCookie(res)).toBeDefined()
  })

  // ---------- Cas d'erreur ----------

  it('INT-AUTH-16 : mauvais mot de passe -> 401 INVALID_CREDENTIALS sans cookie', async () => {
    const res = await login({ email: account.email, password: 'WrongPass123!' })

    expect(res.status).toBe(401)
    expect(res.body).toEqual({
      error: { code: 'INVALID_CREDENTIALS', message: 'Email ou mot de passe incorrect' },
    })
    expect(getAccessCookie(res)).toBeUndefined()
  })

  it('INT-AUTH-17 : email inconnu -> meme reponse que mauvais mot de passe', async () => {
    const wrongPassword = await login({ email: account.email, password: 'WrongPass123!' })
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'WrongPass123!' })

    expect(unknownEmail.status).toBe(wrongPassword.status)
    expect(unknownEmail.body).toEqual(wrongPassword.body)
  })

  it('INT-AUTH-18 : corps vide -> 400 avec erreurs sur email et password', async () => {
    const res = await login({})

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['email', 'password'])
  })

  // ---------- Securite ----------

  it('SEC-AUTH-04 : bcrypt est execute meme si email inconnu (anti timing attack)', async () => {
    const compareSpy = vi.spyOn(bcrypt, 'compare')

    await login({ email: 'nobody@example.com', password: 'WrongPass123!' })

    expect(compareSpy).toHaveBeenCalledTimes(1)
  })

  it('SEC-AUTH-05 : le mot de passe est sensible a la casse', async () => {
    const res = await login({ email: account.email, password: account.password.toLowerCase() })

    expect(res.status).toBe(401)
  })

  it("SEC-AUTH-06 : le mot de passe d'un autre compte ne permet pas de se connecter", async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob', username: 'bob', email: 'bob@example.com', password: 'BobPassword99!' })

    const res = await login({ email: account.email, password: 'BobPassword99!' })

    expect(res.status).toBe(401)
  })
})
