import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { createUserAgent } from './helpers/auth'
import { resetDb } from './helpers/db'

const app = createApp()
type Agent = Awaited<ReturnType<typeof createUserAgent>>

const lastAdmin = {
  error: { code: 'LAST_ADMIN', message: 'Un projet doit garder au moins un administrateur' },
}

describe('Membres d un projet', () => {
  let admin: Agent
  let member: Agent
  let outsider: Agent
  let projectId: string
  let base: string

  const roleOf = async (userId: string) =>
    (await prisma.projectMember.findUnique({ where: { userId_projectId: { userId, projectId } } }))
      ?.role

  const setRole = (userId: string, role: 'ADMIN' | 'MEMBER') =>
    prisma.projectMember.update({
      where: { userId_projectId: { userId, projectId } },
      data: { role },
    })

  beforeEach(async () => {
    await resetDb()
    admin = await createUserAgent(app)
    member = await createUserAgent(app)
    outsider = await createUserAgent(app)
    const created = await admin.agent.post('/api/projects').send({ name: 'Projet' })
    projectId = created.body.project.id
    base = `/api/projects/${projectId}/members`
    await prisma.projectMember.create({ data: { projectId, userId: member.user.id } })
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Lister / ajouter ----------

  it('INT-PROJ-21 : un MEMBER liste les membres, ADMIN en premier, sans email', async () => {
    const res = await member.agent.get(base)

    expect(res.status).toBe(200)
    expect(res.body.members).toHaveLength(2)
    expect(res.body.members[0]).toMatchObject({ role: 'ADMIN', user: { id: admin.user.id } })
    expect(JSON.stringify(res.body)).not.toContain('@example.com')
  })

  it('INT-PROJ-22 : un ADMIN ajoute un membre par pseudo -> 201, role MEMBER par defaut', async () => {
    const res = await admin.agent.post(base).send({ username: outsider.user.username })

    expect(res.status).toBe(201)
    expect(res.body.member).toEqual({
      role: 'MEMBER',
      joinedAt: expect.any(String),
      user: { id: outsider.user.id, name: outsider.user.name, username: outsider.user.username },
    })
    expect(await roleOf(outsider.user.id)).toBe('MEMBER')
  })

  it('INT-PROJ-23 : un ADMIN ajoute directement un autre ADMIN', async () => {
    const res = await admin.agent
      .post(base)
      .send({ username: outsider.user.username, role: 'ADMIN' })

    expect(res.status).toBe(201)
    expect(await roleOf(outsider.user.id)).toBe('ADMIN')
  })

  it('INT-PROJ-24 : le pseudo est normalise (espaces, majuscules)', async () => {
    const res = await admin.agent
      .post(base)
      .send({ username: `  ${outsider.user.username.toUpperCase()} ` })

    expect(res.status).toBe(201)
  })

  it('INT-PROJ-25 : pseudo inconnu -> 404 USER_NOT_FOUND', async () => {
    const res = await admin.agent.post(base).send({ username: 'nobody_here' })

    expect(res.status).toBe(404)
    expect(res.body).toEqual({
      error: { code: 'USER_NOT_FOUND', message: 'Aucun utilisateur avec ce pseudo' },
    })
  })

  it('INT-PROJ-26 : deja membre -> 409 ALREADY_MEMBER', async () => {
    const res = await admin.agent.post(base).send({ username: member.user.username })

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('ALREADY_MEMBER')
  })

  // ---------- Changer de role ----------

  it('INT-PROJ-27 : un ADMIN promeut un MEMBER -> 200', async () => {
    const res = await admin.agent.patch(`${base}/${member.user.id}`).send({ role: 'ADMIN' })

    expect(res.status).toBe(200)
    expect(res.body.member.role).toBe('ADMIN')
  })

  it('INT-PROJ-28 : le dernier ADMIN ne peut pas se retrograder -> 409 LAST_ADMIN', async () => {
    const res = await admin.agent.patch(`${base}/${admin.user.id}`).send({ role: 'MEMBER' })

    expect(res.status).toBe(409)
    expect(res.body).toEqual(lastAdmin)
    expect(await roleOf(admin.user.id)).toBe('ADMIN')
  })

  it("INT-PROJ-29 : avec deux ADMIN, l'un peut se retrograder -> 200", async () => {
    await setRole(member.user.id, 'ADMIN')

    const res = await admin.agent.patch(`${base}/${admin.user.id}`).send({ role: 'MEMBER' })

    expect(res.status).toBe(200)
    expect(await roleOf(admin.user.id)).toBe('MEMBER')
  })

  it('INT-PROJ-30 : changer le role d un non-membre -> 404 MEMBER_NOT_FOUND', async () => {
    const res = await admin.agent.patch(`${base}/${outsider.user.id}`).send({ role: 'ADMIN' })

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('MEMBER_NOT_FOUND')
  })

  // ---------- Retirer / quitter ----------

  it("INT-PROJ-31 : un ADMIN retire un membre -> 204, le membre perd l'acces", async () => {
    const res = await admin.agent.delete(`${base}/${member.user.id}`)

    expect(res.status).toBe(204)
    expect((await member.agent.get(`/api/projects/${projectId}`)).status).toBe(404)
  })

  it('INT-PROJ-32 : un MEMBER quitte le projet -> 204', async () => {
    const res = await member.agent.delete(`${base}/${member.user.id}`)

    expect(res.status).toBe(204)
    expect(await roleOf(member.user.id)).toBeUndefined()
  })

  it('INT-PROJ-33 : le dernier ADMIN ne peut pas quitter le projet -> 409 LAST_ADMIN', async () => {
    const res = await admin.agent.delete(`${base}/${admin.user.id}`)

    expect(res.status).toBe(409)
    expect(res.body).toEqual(lastAdmin)
    expect(await roleOf(admin.user.id)).toBe('ADMIN')
  })

  it('INT-PROJ-34 : membre retire -> ses taches sont desassignees, celles creees restent', async () => {
    const assigned = await prisma.task.create({
      data: { title: 'Assignee', projectId, creatorId: admin.user.id, assigneeId: member.user.id },
    })
    const createdByMember = await prisma.task.create({
      data: { title: 'Creee par le membre', projectId, creatorId: member.user.id },
    })

    await admin.agent.delete(`${base}/${member.user.id}`)

    const task = await prisma.task.findUniqueOrThrow({ where: { id: assigned.id } })
    expect(task.assigneeId).toBeNull()
    expect(await prisma.task.count({ where: { id: createdByMember.id } })).toBe(1)
  })

  // ---------- Securite ----------

  it('SEC-PROJ-11 : un MEMBER ne peut pas ajouter de membre -> 403', async () => {
    const res = await member.agent.post(base).send({ username: outsider.user.username })

    expect(res.status).toBe(403)
    expect(await roleOf(outsider.user.id)).toBeUndefined()
  })

  it('SEC-PROJ-12 : un MEMBER ne peut pas se promouvoir ADMIN -> 403', async () => {
    const res = await member.agent.patch(`${base}/${member.user.id}`).send({ role: 'ADMIN' })

    expect(res.status).toBe(403)
    expect(await roleOf(member.user.id)).toBe('MEMBER')
  })

  it('SEC-PROJ-13 : un MEMBER ne peut pas retirer un autre membre -> 403', async () => {
    await prisma.projectMember.create({ data: { projectId, userId: outsider.user.id } })

    const res = await member.agent.delete(`${base}/${outsider.user.id}`)

    expect(res.status).toBe(403)
    expect(await roleOf(outsider.user.id)).toBe('MEMBER')
  })

  it('SEC-PROJ-14 : un non-membre ne peut pas lister les membres -> 404', async () => {
    const res = await outsider.agent.get(base)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('PROJECT_NOT_FOUND')
  })

  it('SEC-PROJ-15 : deux ADMIN se retrogradent en meme temps -> il en reste un', async () => {
    await setRole(member.user.id, 'ADMIN')

    // Barriere : chaque requete attend que l'autre ait compte les admins (300 ms max)
    const waiting: (() => void)[] = []
    const barrier = () =>
      new Promise<void>((resolve) => {
        waiting.push(resolve)
        if (waiting.length === 2) waiting.forEach((release) => release())
        setTimeout(resolve, 300)
      })

    // Intercepte tx.projectMember.count dans chaque transaction
    const originalTransaction = prisma.$transaction.bind(prisma)
    vi.spyOn(prisma, '$transaction').mockImplementation(((fn: (tx: any) => Promise<unknown>) =>
      originalTransaction((tx: any) =>
        fn(
          new Proxy(tx, {
            get(target, prop) {
              if (prop !== 'projectMember') return target[prop]
              return new Proxy(target.projectMember, {
                get(delegate, method) {
                  if (method !== 'count') return delegate[method]
                  return async (args: unknown) => {
                    const count = await delegate.count(args)
                    await barrier()
                    return count
                  }
                },
              })
            },
          }),
        ),
      )) as never)

    const [a, b] = await Promise.all([
      admin.agent.patch(`${base}/${admin.user.id}`).send({ role: 'MEMBER' }),
      member.agent.patch(`${base}/${member.user.id}`).send({ role: 'MEMBER' }),
    ])

    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(await prisma.projectMember.count({ where: { projectId, role: 'ADMIN' } })).toBe(1)
  })
})
