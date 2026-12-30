import bcrypt from 'bcrypt'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { authMessages } from '@eflowproject/shared'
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
const newPassword = 'N0uveau-mot-de-passe'

const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password })

describe('PATCH /api/auth/me et /api/auth/me/password', () => {
  let agent: ReturnType<typeof request.agent>
  let userId: string

  beforeEach(async () => {
    await resetDb()
    agent = request.agent(app)
    const res = await agent.post('/api/auth/register').send(account)
    userId = res.body.user.id
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- PATCH /me ----------

  it('INT-AUTH-30 : modifie le nom -> 200 et persiste en base', async () => {
    const res = await agent.patch('/api/auth/me').send({ name: 'Kevin Martin' })

    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ id: userId, name: 'Kevin Martin', email: account.email })
    const inDb = await prisma.user.findUnique({ where: { id: userId } })
    expect(inDb?.name).toBe('Kevin Martin')
  })

  it("INT-AUTH-31 : modifie l'email (normalise) -> la connexion marche avec le nouveau", async () => {
    const res = await agent.patch('/api/auth/me').send({ email: ' Kevin.Martin@Example.com ' })

    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('kevin.martin@example.com')
    expect((await login('kevin.martin@example.com', account.password)).status).toBe(200)
  })

  it('INT-AUTH-32 : email deja pris par un autre compte -> 409 EMAIL_TAKEN', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ ...account, username: 'taken_user', email: 'taken@example.com' })

    const res = await agent.patch('/api/auth/me').send({ email: 'taken@example.com' })

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('EMAIL_TAKEN')
  })

  it('INT-AUTH-33 : corps vide -> 400 avec le message updateEmpty', async () => {
    const res = await agent.patch('/api/auth/me').send({})

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.message).toBe(authMessages.updateEmpty)
  })

  it('INT-AUTH-34 : non connecte -> 401 meme avec un corps invalide', async () => {
    const res = await request(app).patch('/api/auth/me').send({})

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })

  // ---------- PATCH /me/password ----------

  it("INT-AUTH-35 : change le mot de passe -> 204, le nouveau marche, l'ancien non", async () => {
    const res = await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: account.password, newPassword })

    expect(res.status).toBe(204)
    expect((await login(account.email, newPassword)).status).toBe(200)
    expect((await login(account.email, account.password)).status).toBe(401)
  })

  it('INT-AUTH-36 : mot de passe actuel incorrect -> 400 INVALID_CURRENT_PASSWORD', async () => {
    const res = await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: 'WrongPass123!', newPassword })

    expect(res.status).toBe(400)
    expect(res.body).toEqual({
      error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Mot de passe actuel incorrect' },
    })
    expect((await login(account.email, account.password)).status).toBe(200)
  })

  it('INT-AUTH-37 : nouveau mot de passe trop faible -> 400 avec fields.newPassword', async () => {
    const res = await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: account.password, newPassword: 'faible' })

    expect(res.status).toBe(400)
    expect(res.body.error.fields.newPassword).toBeDefined()
  })

  // ---------- Securite ----------

  it('SEC-AUTH-16 : PATCH /me ignore password, passwordHash et id', async () => {
    const before = await prisma.user.findUnique({ where: { id: userId } })

    const res = await agent
      .patch('/api/auth/me')
      .send({ name: 'Hacker', password: 'Hack1234567!', passwordHash: 'x', id: 'other-id' })

    expect(res.status).toBe(200)
    const after = await prisma.user.findUnique({ where: { id: userId } })
    expect(after?.passwordHash).toBe(before?.passwordHash)
    expect(after?.name).toBe('Hacker')
  })

  it('SEC-AUTH-17 : changer le mot de passe deconnecte les autres appareils', async () => {
    const otherDevice = request.agent(app)
    await otherDevice
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password })

    await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: account.password, newPassword })

    expect((await otherDevice.post('/api/auth/refresh')).status).toBe(401)
    expect((await agent.post('/api/auth/refresh')).status).toBe(204)
  })

  it('SEC-AUTH-18 : le nouveau mot de passe est stocke hache avec bcrypt', async () => {
    await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: account.password, newPassword })

    const user = await prisma.user.findUnique({ where: { id: userId } })
    expect(user?.passwordHash).not.toBe(newPassword)
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/)
    expect(await bcrypt.compare(newPassword, user!.passwordHash)).toBe(true)
  })

  it('SEC-AUTH-29 : compte supprime pendant la session -> PATCH /me renvoie 401', async () => {
    // Le JWT reste valide 15 min apres la suppression : la base doit avoir le dernier mot
    await prisma.user.deleteMany({ where: { email: account.email } })

    const res = await agent.patch('/api/auth/me').send({ name: 'Fantome' })

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })

  it('SEC-AUTH-30 : compte supprime pendant la session -> PATCH /me/password renvoie 401', async () => {
    await prisma.user.deleteMany({ where: { email: account.email } })

    const res = await agent
      .patch('/api/auth/me/password')
      .send({ currentPassword: account.password, newPassword })

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })
})
