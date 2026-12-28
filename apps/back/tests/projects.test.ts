import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { createUserAgent } from './helpers/auth'
import { resetDb } from './helpers/db'

const app = createApp()
const validProject = {
  name: 'Refonte du site',
  description: 'Nouvelle version',
  endDate: '2027-03-31',
}

const addMember = (projectId: string, userId: string, role: 'ADMIN' | 'MEMBER' = 'MEMBER') =>
  prisma.projectMember.create({ data: { projectId, userId, role } })

describe('POST et GET /api/projects', () => {
  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Creation ----------

  it('INT-PROJ-01 : cree un projet -> 201, le createur est ADMIN', async () => {
    const { agent, user } = await createUserAgent(app)

    const res = await agent.post('/api/projects').send(validProject)

    expect(res.status).toBe(201)
    expect(res.body.project).toMatchObject({
      name: 'Refonte du site',
      description: 'Nouvelle version',
      endDate: '2027-03-31',
      myRole: 'ADMIN',
      taskCounts: { TODO: 0, IN_PROGRESS: 0, DONE: 0 },
    })
    expect(res.body.project.members).toEqual([
      {
        role: 'ADMIN',
        joinedAt: expect.any(String),
        user: { id: user.id, name: user.name, username: user.username },
      },
    ])
  })

  it('INT-PROJ-02 : le createur est enregistre comme ADMIN en base', async () => {
    const { agent, user } = await createUserAgent(app)

    const res = await agent.post('/api/projects').send(validProject)

    const member = await prisma.projectMember.findUnique({
      where: { userId_projectId: { userId: user.id, projectId: res.body.project.id } },
    })
    expect(member?.role).toBe('ADMIN')
  })

  it('INT-PROJ-03 : description vide -> null, date de fin absente -> null', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.post('/api/projects').send({ name: 'Projet', description: '   ' })

    expect(res.status).toBe(201)
    expect(res.body.project.description).toBeNull()
    expect(res.body.project.endDate).toBeNull()
  })

  it('INT-PROJ-04 : donnees invalides -> 400 avec fields, aucun projet cree', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.post('/api/projects').send({ name: '', endDate: '2027-02-30' })

    expect(res.status).toBe(400)
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['endDate', 'name'])
    expect(await prisma.project.count()).toBe(0)
  })

  it('INT-PROJ-05 : non connecte -> 401', async () => {
    const res = await request(app).post('/api/projects').send(validProject)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })

  // ---------- Liste ----------

  it('INT-PROJ-06 : aucun projet -> liste vide', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.get('/api/projects')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ projects: [] })
  })

  it('INT-PROJ-07 : la liste renvoie memberCount et taskCounts', async () => {
    const { agent, user } = await createUserAgent(app)
    const created = await agent.post('/api/projects').send(validProject)
    const projectId = created.body.project.id
    await prisma.task.createMany({
      data: [
        { title: 'A', projectId, creatorId: user.id, status: 'TODO' },
        { title: 'B', projectId, creatorId: user.id, status: 'TODO' },
        { title: 'C', projectId, creatorId: user.id, status: 'DONE' },
      ],
    })

    const res = await agent.get('/api/projects')

    expect(res.body.projects).toHaveLength(1)
    expect(res.body.projects[0]).toMatchObject({
      myRole: 'ADMIN',
      memberCount: 1,
      taskCounts: { TODO: 2, IN_PROGRESS: 0, DONE: 1 },
    })
  })

  it('INT-PROJ-08 : la liste est triee du plus recemment modifie au plus ancien', async () => {
    const { agent } = await createUserAgent(app)
    const first = await agent.post('/api/projects').send({ name: 'Ancien' })
    await agent.post('/api/projects').send({ name: 'Recent' })
    await prisma.project.update({
      where: { id: first.body.project.id },
      data: { name: 'Ancien modifie' },
    })

    const res = await agent.get('/api/projects')

    expect(res.body.projects.map((p: { name: string }) => p.name)).toEqual([
      'Ancien modifie',
      'Recent',
    ])
  })

  // ---------- Securite ----------

  it("SEC-PROJ-01 : la liste ne contient jamais les projets d'un autre utilisateur", async () => {
    const alice = await createUserAgent(app)
    const bob = await createUserAgent(app)
    await alice.agent.post('/api/projects').send({ name: 'Projet secret d Alice' })

    const res = await bob.agent.get('/api/projects')

    expect(res.body.projects).toEqual([])
  })

  it('SEC-PROJ-02 : les membres renvoyes ne contiennent jamais d email', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.post('/api/projects').send(validProject)

    expect(JSON.stringify(res.body)).not.toContain('@example.com')
  })

  it('SEC-PROJ-03 : impossible d injecter des membres ou un id a la creation', async () => {
    const { agent, user } = await createUserAgent(app)
    const intruder = await createUserAgent(app)

    const res = await agent.post('/api/projects').send({
      ...validProject,
      id: '00000000-0000-0000-0000-000000000000',
      members: [{ userId: intruder.user.id, role: 'ADMIN' }],
    })

    expect(res.status).toBe(201)
    expect(res.body.project.id).not.toBe('00000000-0000-0000-0000-000000000000')
    expect(res.body.project.members).toHaveLength(1)
    expect(res.body.project.members[0].user.id).toBe(user.id)
  })
})

describe('GET /api/projects/:projectId', () => {
  beforeEach(async () => {
    await resetDb()
  })

  it('INT-PROJ-09 : un ADMIN voit le detail du projet', async () => {
    const { agent } = await createUserAgent(app)
    const created = await agent.post('/api/projects').send(validProject)

    const res = await agent.get(`/api/projects/${created.body.project.id}`)

    expect(res.status).toBe(200)
    expect(res.body.project).toMatchObject({
      id: created.body.project.id,
      name: validProject.name,
      myRole: 'ADMIN',
    })
  })

  it('INT-PROJ-10 : un MEMBER voit le detail avec myRole = MEMBER', async () => {
    const admin = await createUserAgent(app)
    const member = await createUserAgent(app)
    const created = await admin.agent.post('/api/projects').send(validProject)
    await addMember(created.body.project.id, member.user.id)

    const res = await member.agent.get(`/api/projects/${created.body.project.id}`)

    expect(res.status).toBe(200)
    expect(res.body.project.myRole).toBe('MEMBER')
  })

  it('INT-PROJ-11 : les membres sont tries ADMIN d abord, puis par nom', async () => {
    const admin = await createUserAgent(app, { name: 'Zoe' })
    const anna = await createUserAgent(app, { name: 'Anna' })
    const bob = await createUserAgent(app, { name: 'Bob' })
    const created = await admin.agent.post('/api/projects').send(validProject)
    await addMember(created.body.project.id, bob.user.id)
    await addMember(created.body.project.id, anna.user.id)

    const res = await admin.agent.get(`/api/projects/${created.body.project.id}`)

    expect(res.body.project.members.map((m: { user: { name: string } }) => m.user.name)).toEqual([
      'Zoe',
      'Anna',
      'Bob',
    ])
  })

  it('INT-PROJ-12 : projet inexistant -> 404 PROJECT_NOT_FOUND', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.get('/api/projects/7f3c2a9e-1b4d-4c8e-9f2a-3d5e6b7c8a90')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({
      error: { code: 'PROJECT_NOT_FOUND', message: 'Projet introuvable' },
    })
  })

  it('INT-PROJ-13 : identifiant mal forme -> 404', async () => {
    const { agent } = await createUserAgent(app)

    const res = await agent.get('/api/projects/pas-un-uuid')

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('PROJECT_NOT_FOUND')
  })

  // ---------- Securite ----------

  it("SEC-PROJ-04 : un non-membre recoit la meme reponse qu'un projet inexistant (IDOR)", async () => {
    const alice = await createUserAgent(app)
    const bob = await createUserAgent(app)
    const created = await alice.agent.post('/api/projects').send(validProject)

    const existing = await bob.agent.get(`/api/projects/${created.body.project.id}`)
    const missing = await bob.agent.get('/api/projects/7f3c2a9e-1b4d-4c8e-9f2a-3d5e6b7c8a90')

    expect(existing.status).toBe(404)
    expect(existing.body).toEqual(missing.body)
  })

  it('SEC-PROJ-05 : non connecte -> 401 et non 404', async () => {
    const { agent } = await createUserAgent(app)
    const created = await agent.post('/api/projects').send(validProject)

    const res = await request(app).get(`/api/projects/${created.body.project.id}`)

    expect(res.status).toBe(401)
  })

  it("SEC-PROJ-06 : un membre retire perd immediatement l'acces", async () => {
    const admin = await createUserAgent(app)
    const member = await createUserAgent(app)
    const created = await admin.agent.post('/api/projects').send(validProject)
    const projectId = created.body.project.id
    await addMember(projectId, member.user.id)
    expect((await member.agent.get(`/api/projects/${projectId}`)).status).toBe(200)

    await prisma.projectMember.delete({
      where: { userId_projectId: { userId: member.user.id, projectId } },
    })

    expect((await member.agent.get(`/api/projects/${projectId}`)).status).toBe(404)
  })
})

describe('PATCH et DELETE /api/projects/:projectId', () => {
  let admin: Awaited<ReturnType<typeof createUserAgent>>
  let member: Awaited<ReturnType<typeof createUserAgent>>
  let projectId: string

  beforeEach(async () => {
    await resetDb()
    admin = await createUserAgent(app)
    member = await createUserAgent(app)
    const created = await admin.agent.post('/api/projects').send(validProject)
    projectId = created.body.project.id
    await addMember(projectId, member.user.id)
  })

  // ---------- PATCH ----------

  it('INT-PROJ-14 : un ADMIN modifie le nom -> 200, le reste inchange', async () => {
    const res = await admin.agent.patch(`/api/projects/${projectId}`).send({ name: 'Nouveau nom' })

    expect(res.status).toBe(200)
    expect(res.body.project).toMatchObject({
      name: 'Nouveau nom',
      description: validProject.description,
      endDate: validProject.endDate,
    })
  })

  it('INT-PROJ-15 : endDate et description a null les effacent', async () => {
    const res = await admin.agent
      .patch(`/api/projects/${projectId}`)
      .send({ endDate: null, description: null })

    expect(res.status).toBe(200)
    expect(res.body.project.endDate).toBeNull()
    expect(res.body.project.description).toBeNull()
  })

  it('INT-PROJ-16 : corps vide -> 400 VALIDATION_ERROR', async () => {
    const res = await admin.agent.patch(`/api/projects/${projectId}`).send({})

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('INT-PROJ-17 : la modification met a jour updatedAt', async () => {
    const before = await prisma.project.findUniqueOrThrow({ where: { id: projectId } })

    await admin.agent.patch(`/api/projects/${projectId}`).send({ name: 'Nouveau nom' })

    const after = await prisma.project.findUniqueOrThrow({ where: { id: projectId } })
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime())
  })

  // ---------- DELETE ----------

  it('INT-PROJ-18 : un ADMIN supprime le projet -> 204, puis 404', async () => {
    const res = await admin.agent.delete(`/api/projects/${projectId}`)

    expect(res.status).toBe(204)
    expect((await admin.agent.get(`/api/projects/${projectId}`)).status).toBe(404)
  })

  it('INT-PROJ-19 : la suppression efface aussi les membres et les taches', async () => {
    await prisma.task.create({ data: { title: 'T', projectId, creatorId: admin.user.id } })

    await admin.agent.delete(`/api/projects/${projectId}`)

    expect(await prisma.projectMember.count({ where: { projectId } })).toBe(0)
    expect(await prisma.task.count({ where: { projectId } })).toBe(0)
    expect(await prisma.user.count()).toBe(2)
  })

  it('INT-PROJ-20 : un ADMIN change la date de fin', async () => {
    const res = await admin.agent
      .patch(`/api/projects/${projectId}`)
      .send({ endDate: '2027-06-30' })

    expect(res.status).toBe(200)
    expect(res.body.project.endDate).toBe('2027-06-30')
  })

  // ---------- Securite ----------

  it('SEC-PROJ-07 : un MEMBER ne peut pas modifier le projet -> 403 FORBIDDEN', async () => {
    const res = await member.agent.patch(`/api/projects/${projectId}`).send({ name: 'Pirate' })

    expect(res.status).toBe(403)
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Action reservee aux administrateurs du projet' },
    })
    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } })
    expect(project.name).toBe(validProject.name)
  })

  it('SEC-PROJ-08 : un MEMBER ne peut pas supprimer le projet -> 403, projet intact', async () => {
    const res = await member.agent.delete(`/api/projects/${projectId}`)

    expect(res.status).toBe(403)
    expect(await prisma.project.count({ where: { id: projectId } })).toBe(1)
  })

  it('SEC-PROJ-09 : un non-membre ne peut ni modifier ni supprimer -> 404', async () => {
    const outsider = await createUserAgent(app)

    const patch = await outsider.agent.patch(`/api/projects/${projectId}`).send({ name: 'Pirate' })
    const del = await outsider.agent.delete(`/api/projects/${projectId}`)

    expect(patch.status).toBe(404)
    expect(del.status).toBe(404)
    expect(await prisma.project.count({ where: { id: projectId } })).toBe(1)
  })

  it('SEC-PROJ-10 : un MEMBER recoit 403 avant toute validation du corps', async () => {
    const res = await member.agent.patch(`/api/projects/${projectId}`).send({ name: '' })

    expect(res.status).toBe(403)
  })
})
