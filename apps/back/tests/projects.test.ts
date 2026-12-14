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
