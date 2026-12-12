import { createHash } from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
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
const invalidRefresh = {
  error: { code: 'INVALID_REFRESH_TOKEN', message: 'Session expiree, veuillez vous reconnecter' },
}

const getCookie = (res: request.Response, name: string) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`))
const cookieValue = (cookie: string | undefined) => cookie?.split(';')[0].split('=')[1] ?? ''
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

const refreshWith = (token: string) =>
  request(app).post('/api/auth/refresh').set('Cookie', `refresh_token=${token}`)

describe('POST /api/auth/refresh et /api/auth/logout', () => {
  let userId: string
  let refreshToken: string

  beforeEach(async () => {
    await resetDb()
    const res = await request(app).post('/api/auth/register').send(account)
    userId = res.body.user.id
    refreshToken = cookieValue(getCookie(res, 'refresh_token'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Cas nominaux ----------

  it('INT-AUTH-22 : register pose un refresh_token HttpOnly, Path=/api/auth, 7 jours', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...account, username: 'other_user', email: 'other@example.com' })
    const cookie = getCookie(res, 'refresh_token')

    expect(cookie).toBeDefined()
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(cookie).toContain('Path=/api/auth')
    expect(cookie).toContain('Max-Age=604800')
  })

  it('INT-AUTH-23 : refresh valide -> 204 + nouveaux cookies access et refresh', async () => {
    const res = await refreshWith(refreshToken)

    expect(res.status).toBe(204)
    expect(getCookie(res, 'access_token')).toBeDefined()
    const newRefresh = cookieValue(getCookie(res, 'refresh_token'))
    expect(newRefresh).not.toBe('')
    expect(newRefresh).not.toBe(refreshToken)
  })

  it("INT-AUTH-24 : apres refresh, l'ancien token est revoque en base", async () => {
    await refreshWith(refreshToken)

    const old = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } })
    expect(old?.revokedAt).not.toBeNull()
    expect(await prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(1)
  })

  it('INT-AUTH-25 : logout -> 204, cookies supprimes, token revoque', async () => {
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `refresh_token=${refreshToken}`)

    expect(res.status).toBe(204)
    expect(getCookie(res, 'access_token')).toContain('Expires=Thu, 01 Jan 1970')
    expect(getCookie(res, 'refresh_token')).toContain('Expires=Thu, 01 Jan 1970')
    expect((await refreshWith(refreshToken)).status).toBe(401)
  })

  it('INT-AUTH-26 : logout sans cookie -> 204 quand meme', async () => {
    const res = await request(app).post('/api/auth/logout')

    expect(res.status).toBe(204)
  })

  // ---------- Cas d'erreur ----------

  it('INT-AUTH-27 : refresh sans cookie -> 401 INVALID_REFRESH_TOKEN', async () => {
    const res = await request(app).post('/api/auth/refresh')

    expect(res.status).toBe(401)
    expect(res.body).toEqual(invalidRefresh)
  })

  it('INT-AUTH-28 : refresh avec un token inconnu -> 401', async () => {
    const res = await refreshWith('unknown-token-value')

    expect(res.status).toBe(401)
    expect(res.body).toEqual(invalidRefresh)
  })

  it('INT-AUTH-29 : refresh avec un token expire -> 401', async () => {
    await prisma.refreshToken.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })

    const res = await refreshWith(refreshToken)

    expect(res.status).toBe(401)
  })

  // ---------- Securite ----------

  it('SEC-AUTH-12 : le refresh token est stocke hache, jamais en clair', async () => {
    const rows = await prisma.refreshToken.findMany({ where: { userId } })

    expect(rows).toHaveLength(1)
    expect(rows[0].tokenHash).not.toBe(refreshToken)
    expect(rows[0].tokenHash).toBe(sha256(refreshToken))
  })

  it('SEC-AUTH-13 : reutiliser un token deja utilise revoque toutes les sessions', async () => {
    const first = await refreshWith(refreshToken)
    const newToken = cookieValue(getCookie(first, 'refresh_token'))

    const reuse = await refreshWith(refreshToken)

    expect(reuse.status).toBe(401)
    expect((await refreshWith(newToken)).status).toBe(401)
    expect(await prisma.refreshToken.count({ where: { userId, revokedAt: null } })).toBe(0)
  })

  it('SEC-AUTH-14 : deux refresh simultanes avec le meme token -> un seul reussit', async () => {
    // Force le pire cas : les 2 requetes lisent le token AVANT que l'une des deux ne le revoque
    const findUnique = prisma.refreshToken.findUnique.bind(prisma.refreshToken)
    const waiting: (() => void)[] = []
    vi.spyOn(prisma.refreshToken, 'findUnique').mockImplementation((async (args: never) => {
      const row = await findUnique(args)
      await new Promise<void>((resolve) => {
        waiting.push(resolve)
        if (waiting.length === 2) waiting.forEach((release) => release())
      })
      return row
    }) as never)

    const results = await Promise.all([refreshWith(refreshToken), refreshWith(refreshToken)])

    expect(results.map((r) => r.status).sort()).toEqual([204, 401])
  })

  it('SEC-AUTH-15 : compte supprime -> ses refresh tokens ne marchent plus', async () => {
    await prisma.user.delete({ where: { id: userId } })

    const res = await refreshWith(refreshToken)

    expect(res.status).toBe(401)
  })

  it('SEC-AUTH-19 : un token revoque par logout ne deconnecte pas les autres appareils', async () => {
    const otherDevice = await request(app)
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password })
    const otherToken = cookieValue(getCookie(otherDevice, 'refresh_token'))

    await request(app).post('/api/auth/logout').set('Cookie', `refresh_token=${refreshToken}`)

    expect((await refreshWith(refreshToken)).status).toBe(401)
    expect((await refreshWith(otherToken)).status).toBe(204)
  })
})
