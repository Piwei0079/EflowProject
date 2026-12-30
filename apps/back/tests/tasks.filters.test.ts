import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import type { Response } from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { createUserAgent } from './helpers/auth'
import { resetDb } from './helpers/db'

const app = createApp()
type Agent = Awaited<ReturnType<typeof createUserAgent>>

const dayOffset = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const due = (days: number) => new Date(dayOffset(days))
// Tri alphabetique : ces tests verifient QUELLES taches sortent, pas leur ordre
const titles = (res: Response) => res.body.tasks.map((t: { title: string }) => t.title).sort()

describe('Filtres et recherche des taches', () => {
  let admin: Agent
  let member: Agent
  let outsider: Agent
  let projectA: string
  let projectB: string
  let projectC: string

  beforeEach(async () => {
    await resetDb()
    admin = await createUserAgent(app)
    member = await createUserAgent(app)
    outsider = await createUserAgent(app)

    projectA = (await admin.agent.post('/api/projects').send({ name: 'A' })).body.project.id
    projectB = (await admin.agent.post('/api/projects').send({ name: 'B' })).body.project.id
    projectC = (await outsider.agent.post('/api/projects').send({ name: 'C' })).body.project.id
    await prisma.projectMember.create({ data: { projectId: projectA, userId: member.user.id } })

    const a = { projectId: projectA, creatorId: admin.user.id }
    await prisma.task.createMany({
      data: [
        {
          ...a,
          title: 'Maquette accueil',
          status: 'TODO',
          priority: 'HIGH',
          dueDate: due(-2),
          assigneeId: member.user.id,
        },
        {
          ...a,
          title: 'Maquette contact',
          status: 'IN_PROGRESS',
          priority: 'NORMAL',
          dueDate: due(3),
          assigneeId: admin.user.id,
        },
        {
          ...a,
          title: 'Deployer serveur',
          status: 'DONE',
          priority: 'LOW',
          dueDate: due(-5),
          assigneeId: member.user.id,
        },
        { ...a, title: 'Rediger doc', status: 'TODO', priority: 'NORMAL' },
        { ...a, title: 'Taux 50% atteint', status: 'TODO', priority: 'LOW', dueDate: due(30) },
        {
          projectId: projectB,
          creatorId: admin.user.id,
          title: 'Maquette admin',
          status: 'TODO',
          priority: 'HIGH',
          dueDate: due(-1),
          assigneeId: admin.user.id,
        },
        {
          projectId: projectC,
          creatorId: outsider.user.id,
          title: 'Maquette secrete',
          status: 'TODO',
          priority: 'HIGH',
          dueDate: due(-1),
        },
      ],
    })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Filtres simples ----------

  it("INT-TASK-20 : sans filtre, renvoie les taches de tous mes projets et seulement d'eux", async () => {
    const adminRes = await admin.agent.get('/api/tasks')
    const memberRes = await member.agent.get('/api/tasks')

    expect(adminRes.status).toBe(200)
    expect(adminRes.body.tasks).toHaveLength(6)
    expect(memberRes.body.tasks).toHaveLength(5)
    expect(titles(adminRes)).not.toContain('Maquette secrete')
  })

  it('INT-TASK-21 : filtre par statut', async () => {
    const res = await admin.agent.get('/api/tasks?status=TODO')
    expect(titles(res)).toEqual([
      'Maquette accueil',
      'Maquette admin',
      'Rediger doc',
      'Taux 50% atteint',
    ])
  })

  it('INT-TASK-22 : filtre par priorite', async () => {
    const res = await admin.agent.get('/api/tasks?priority=HIGH')
    expect(titles(res)).toEqual(['Maquette accueil', 'Maquette admin'])
  })

  it('INT-TASK-23 : combine statut, priorite et projet', async () => {
    const res = await admin.agent.get(`/api/tasks?status=TODO&priority=HIGH&projectId=${projectA}`)
    expect(titles(res)).toEqual(['Maquette accueil'])
  })

  it('INT-TASK-24 : assigneeId=me et assigneeId=none', async () => {
    const mine = await member.agent.get('/api/tasks?assigneeId=me')
    const none = await member.agent.get('/api/tasks?assigneeId=none')

    expect(titles(mine)).toEqual(['Deployer serveur', 'Maquette accueil'])
    expect(titles(none)).toEqual(['Rediger doc', 'Taux 50% atteint'])
  })

  it("INT-TASK-25 : filtre par responsable (id d'un membre)", async () => {
    const res = await admin.agent.get(`/api/tasks?assigneeId=${member.user.id}`)
    expect(titles(res)).toEqual(['Deployer serveur', 'Maquette accueil'])
  })

  // ---------- Echeances et retard ----------

  it('INT-TASK-26 : intervalle d echeance (7 prochains jours), sans les taches sans echeance', async () => {
    const res = await admin.agent.get(
      `/api/tasks?dueAfter=${dayOffset(0)}&dueBefore=${dayOffset(7)}`,
    )
    expect(titles(res)).toEqual(['Maquette contact'])
  })

  it('INT-TASK-27 : overdue=true renvoie les taches en retard, pas les terminees', async () => {
    const res = await admin.agent.get('/api/tasks?overdue=true')

    expect(titles(res)).toEqual(['Maquette accueil', 'Maquette admin'])
    expect(res.body.tasks.every((t: { overdue: boolean }) => t.overdue)).toBe(true)
  })

  it('INT-TASK-28 : overdue=false inclut les taches sans echeance et les terminees', async () => {
    const res = await admin.agent.get('/api/tasks?overdue=false')
    expect(titles(res)).toEqual([
      'Deployer serveur',
      'Maquette contact',
      'Rediger doc',
      'Taux 50% atteint',
    ])
  })

  // ---------- Recherche ----------

  it('INT-TASK-29 : recherche dans le titre sans tenir compte des majuscules', async () => {
    const res = await admin.agent.get('/api/tasks?q=MAQUETTE')
    expect(titles(res)).toEqual(['Maquette accueil', 'Maquette admin', 'Maquette contact'])
  })

  it('INT-TASK-30 : aucun resultat renvoie 200 et une liste vide', async () => {
    const res = await admin.agent.get('/api/tasks?q=introuvable&status=DONE')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ tasks: [] })
  })

  it("INT-TASK-31 : les filtres marchent sur la route d'un projet, qui ignore ?projectId=", async () => {
    const res = await admin.agent.get(
      `/api/projects/${projectA}/tasks?status=TODO&projectId=${projectB}`,
    )

    expect(res.status).toBe(200)
    expect(titles(res)).toEqual(['Maquette accueil', 'Rediger doc', 'Taux 50% atteint'])
  })

  // ---------- Securite ----------

  it('SEC-TASK-14 : les jokers SQL % et _ sont cherches comme du texte', async () => {
    const a = { projectId: projectA, creatorId: admin.user.id }
    await prisma.task.createMany({
      data: [
        { ...a, title: 'code_source' },
        { ...a, title: 'codeXsource' },
      ],
    })

    const percent = await admin.agent.get(`/api/tasks?q=${encodeURIComponent('%')}`)
    const underscore = await admin.agent.get('/api/tasks?q=code_')

    expect(titles(percent)).toEqual(['Taux 50% atteint'])
    expect(titles(underscore)).toEqual(['code_source'])
  })

  it("SEC-TASK-15 : ?projectId= d'un projet dont on n'est pas membre donne une liste vide", async () => {
    const res = await admin.agent.get(`/api/tasks?projectId=${projectC}`)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ tasks: [] })
  })

  it("SEC-TASK-16 : la recherche ne remonte jamais les taches d'un autre projet", async () => {
    const res = await outsider.agent.get('/api/tasks?q=maquette')
    expect(titles(res)).toEqual(['Maquette secrete'])
  })

  it('SEC-TASK-17 : un filtre invalide ou repete renvoie 400, jamais 500', async () => {
    const invalid = await admin.agent.get('/api/tasks?status=URGENT')
    const repeated = await admin.agent.get('/api/tasks?status=TODO&status=DONE')
    const badDate = await admin.agent.get('/api/tasks?dueBefore=2027-02-30')

    for (const res of [invalid, repeated, badDate]) {
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
    expect(invalid.body.error.fields.status).toBeDefined()
  })

  it('SEC-TASK-18 : sans session, GET /api/tasks renvoie 401', async () => {
    const res = await request(app).get('/api/tasks')
    expect(res.status).toBe(401)
  })
})
