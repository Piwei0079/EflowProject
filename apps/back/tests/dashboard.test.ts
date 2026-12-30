import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { createUserAgent } from './helpers/auth'
import { resetDb } from './helpers/db'

const app = createApp()
type Agent = Awaited<ReturnType<typeof createUserAgent>>

const due = (days: number) =>
  new Date(new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10))
const titles = (tasks: { title: string }[]) => tasks.map((t) => t.title)

describe('Tableau de bord', () => {
  let admin: Agent
  let member: Agent
  let outsider: Agent
  let projectA: string

  beforeEach(async () => {
    await resetDb()
    admin = await createUserAgent(app)
    member = await createUserAgent(app)
    outsider = await createUserAgent(app)

    projectA = (await admin.agent.post('/api/projects').send({ name: 'A' })).body.project.id
    const projectC = (await outsider.agent.post('/api/projects').send({ name: 'C' })).body.project
      .id
    await prisma.projectMember.create({ data: { projectId: projectA, userId: member.user.id } })

    const a = { projectId: projectA, creatorId: admin.user.id }
    await prisma.task.createMany({
      data: [
        { ...a, title: 'Retard 1', status: 'TODO', dueDate: due(-10), assigneeId: member.user.id },
        {
          ...a,
          title: 'Retard 2',
          status: 'IN_PROGRESS',
          dueDate: due(-1),
          assigneeId: admin.user.id,
        },
        {
          ...a,
          title: 'Termine en retard',
          status: 'DONE',
          dueDate: due(-3),
          assigneeId: member.user.id,
        },
        { ...a, title: 'Aujourd hui', status: 'TODO', dueDate: due(0), assigneeId: member.user.id },
        { ...a, title: 'Dans 7 jours', status: 'TODO', dueDate: due(7) },
        { ...a, title: 'Dans 8 jours', status: 'TODO', dueDate: due(8) },
        { ...a, title: 'Sans echeance', status: 'TODO' },
        {
          ...a,
          title: 'Termine bientot',
          status: 'DONE',
          dueDate: due(2),
          assigneeId: member.user.id,
        },
        {
          projectId: projectC,
          creatorId: outsider.user.id,
          title: 'Secret',
          dueDate: due(-5),
          assigneeId: outsider.user.id,
        },
      ],
    })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('INT-DASH-01 : compte les taches par statut et au total', async () => {
    const res = await admin.agent.get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body.counts).toEqual({ TODO: 5, IN_PROGRESS: 1, DONE: 2, total: 8 })
  })

  it('INT-DASH-02 : assignedToMe ne compte que mes taches non terminees', async () => {
    const res = await member.agent.get('/api/dashboard')
    // Retard 1 + Aujourd hui (les deux taches terminees ne comptent pas)
    expect(res.body.assignedToMe).toBe(2)
  })

  it('INT-DASH-03 : liste les retards, la plus ancienne echeance en premier, sans les terminees', async () => {
    const res = await admin.agent.get('/api/dashboard')

    expect(res.body.overdue.count).toBe(2)
    expect(titles(res.body.overdue.tasks)).toEqual(['Retard 1', 'Retard 2'])
    expect(res.body.overdue.tasks[0]).toMatchObject({ overdue: true, project: { id: projectA } })
  })

  it("INT-DASH-04 : echeances proches : aujourd'hui et J+7 inclus, J+8 et terminees exclues", async () => {
    const res = await admin.agent.get('/api/dashboard')

    expect(res.body.dueSoon.count).toBe(2)
    expect(titles(res.body.dueSoon.tasks)).toEqual(['Aujourd hui', 'Dans 7 jours'])
  })

  it('INT-DASH-05 : renvoie au plus 5 taches par liste mais le nombre total exact', async () => {
    await prisma.task.createMany({
      data: Array.from({ length: 6 }, (_, i) => ({
        projectId: projectA,
        creatorId: admin.user.id,
        title: `Vieux retard ${i}`,
        dueDate: due(-20 - i),
      })),
    })

    const res = await admin.agent.get('/api/dashboard')

    expect(res.body.overdue.count).toBe(8)
    expect(res.body.overdue.tasks).toHaveLength(5)
    expect(res.body.overdue.tasks[0].title).toBe('Vieux retard 5')
  })

  it('INT-DASH-06 : un utilisateur sans projet recoit des compteurs a zero', async () => {
    const newcomer = await createUserAgent(app)

    const res = await newcomer.agent.get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      counts: { TODO: 0, IN_PROGRESS: 0, DONE: 0, total: 0 },
      assignedToMe: 0,
      overdue: { count: 0, tasks: [] },
      dueSoon: { count: 0, tasks: [] },
    })
  })

  it('SEC-DASH-01 : sans session, le tableau de bord renvoie 401', async () => {
    const res = await request(app).get('/api/dashboard')
    expect(res.status).toBe(401)
  })

  it("SEC-DASH-02 : ne compte jamais les taches des projets dont on n'est pas membre", async () => {
    const adminRes = await admin.agent.get('/api/dashboard')
    const outsiderRes = await outsider.agent.get('/api/dashboard')

    expect(JSON.stringify(adminRes.body)).not.toContain('Secret')
    expect(outsiderRes.body.counts.total).toBe(1)
    expect(titles(outsiderRes.body.overdue.tasks)).toEqual(['Secret'])
  })
})
