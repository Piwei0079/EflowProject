import bcrypt from 'bcryptjs'
import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { resetDb } from './helpers/db'

const app = createApp()
const valid = {
  name: 'Kevin',
  username: 'kevin_m',
  email: 'kevin@example.com',
  password: 'Kwhbfc6%?dfY',
}

const register = (body: unknown) =>
  request(app)
    .post('/api/auth/register')
    .send(body as object)

describe('POST /api/auth/register', () => {
  beforeEach(async () => {
    await resetDb()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Cas nominaux ----------

  it('INT-AUTH-01 : cree le compte et renvoie 201 avec les donnees publiques', async () => {
    const res = await register(valid)

    expect(res.status).toBe(201)
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Kevin',
      username: 'kevin_m',
      email: 'kevin@example.com',
      createdAt: expect.any(String),
    })
    expect(res.body.user).not.toHaveProperty('passwordHash')
  })

  it("INT-AUTH-02 : enregistre l'utilisateur en base avec l'email normalise", async () => {
    await register({ ...valid, email: '  Kevin@Example.COM ' })

    const user = await prisma.user.findUnique({ where: { email: 'kevin@example.com' } })
    expect(user).not.toBeNull()
  })

  it('INT-AUTH-03 : stocke le mot de passe hache avec bcrypt, jamais en clair', async () => {
    await register(valid)

    const user = await prisma.user.findUniqueOrThrow({ where: { email: valid.email } })
    expect(user.passwordHash).not.toBe(valid.password)
    expect(user.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/)
    expect(await bcrypt.compare(valid.password, user.passwordHash)).toBe(true)
  })

  // ---------- Erreurs metier ----------

  it('INT-AUTH-04 : refuse un email deja utilise (409 EMAIL_TAKEN)', async () => {
    await register(valid)
    const res = await register({ ...valid, name: 'Autre' })

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('EMAIL_TAKEN')
    expect(await prisma.user.count()).toBe(1)
  })

  it('INT-AUTH-05 : refuse le meme email avec une casse differente (409)', async () => {
    await register(valid)
    const res = await register({ ...valid, email: 'KEVIN@example.com' })

    expect(res.status).toBe(409)
    expect(await prisma.user.count()).toBe(1)
  })

  it('INT-AUTH-06 : deux inscriptions simultanees avec le meme email -> un seul compte cree', async () => {
    const [a, b] = await Promise.all([register(valid), register(valid)])

    expect([a.status, b.status].sort()).toEqual([201, 409])
    expect(await prisma.user.count()).toBe(1)
  })

  // ---------- Erreurs de validation ----------

  it('INT-AUTH-07 : renvoie 400 avec le detail par champ et ne cree aucun compte', async () => {
    const res = await register({ name: 'Kevin', email: 'pas-un-email', password: 'court' })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.fields).toHaveProperty('email')
    expect(res.body.error.fields).toHaveProperty('password')
    expect(await prisma.user.count()).toBe(0)
  })

  it('INT-AUTH-08 : renvoie 400 pour un corps vide, avec les 3 champs en erreur', async () => {
    const res = await register({})

    expect(res.status).toBe(400)
    expect(Object.keys(res.body.error.fields).sort()).toEqual([
      'email',
      'name',
      'password',
      'username',
    ])
  })

  it('INT-AUTH-09 : renvoie 400 pour un JSON mal forme', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": "Kevin",')

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('INT-AUTH-10 : renvoie 404 au format du contrat pour une route inconnue', async () => {
    const res = await request(app).post('/api/auth/inexistant')

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })
})

describe('Securite - POST /api/auth/register', () => {
  beforeEach(async () => {
    await resetDb()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('SEC-AUTH-01 : ignore les champs non autorises (assignation de masse)', async () => {
    const res = await register({
      ...valid,
      id: '00000000-0000-0000-0000-000000000000',
      passwordHash: 'hash-injecte',
      createdAt: '2000-01-01T00:00:00.000Z',
    })

    expect(res.status).toBe(201)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: valid.email } })
    expect(user.id).not.toBe('00000000-0000-0000-0000-000000000000')
    expect(user.passwordHash).not.toBe('hash-injecte')
    expect(user.createdAt.getFullYear()).not.toBe(2000)
  })

  it("SEC-AUTH-02 : une tentative d'injection SQL est stockee comme du texte", async () => {
    const name = `Robert'); DROP TABLE "User";--`
    const res = await register({ ...valid, name })

    expect(res.status).toBe(201)
    expect(res.body.user.name).toBe(name)
    expect(await prisma.user.count()).toBe(1) // la table existe toujours
  })

  it('SEC-AUTH-03 : une erreur interne ne divulgue aucun detail technique (500)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(prisma.user, 'create').mockRejectedValueOnce(
      new Error('connexion refusee a postgres://eflow:secret@db:5432'),
    )

    const res = await register(valid)

    expect(res.status).toBe(500)
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Erreur interne du serveur' },
    })
    expect(JSON.stringify(res.body)).not.toContain('secret')
  })
})
