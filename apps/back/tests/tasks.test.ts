import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'
import { createUserAgent } from './helpers/auth'
import { resetDb } from './helpers/db'

const app = createApp()
type Agent = Awaited<ReturnType<typeof createUserAgent>>

const dayOffset = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

describe('Taches d un projet', () => {
  let admin: Agent
  let member: Agent
  let outsider: Agent
  let projectId: string
  let base: string

  beforeEach(async () => {
    await resetDb()
    admin = await createUserAgent(app)
    member = await createUserAgent(app)
    outsider = await createUserAgent(app)
    const created = await admin.agent.post('/api/projects').send({ name: 'Projet' })
    projectId = created.body.project.id
    base = `/api/projects/${projectId}/tasks`
    await prisma.projectMember.create({ data: { projectId, userId: member.user.id } })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  // ---------- Creation ----------

  it('INT-TASK-01 : un MEMBER cree une tache avec un titre seul (valeurs par defaut)', async () => {
    const res = await member.agent.post(base).send({ title: 'Maquette' })

    expect(res.status).toBe(201)
    expect(res.body.task).toMatchObject({
      title: 'Maquette',
      description: null,
      status: 'TODO',
      priority: 'NORMAL',
      dueDate: null,
      overdue: false,
      assignee: null,
      project: { id: projectId, name: 'Projet' },
      creator: { id: member.user.id },
    })
  })

  it('INT-TASK-02 : cree une tache complete assignee a un membre, sans email', async () => {
    const res = await admin.agent.post(base).send({
      title: 'Maquette',
      description: 'Mobile et desktop',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      dueDate: '2099-01-10',
      assigneeId: member.user.id,
    })

    expect(res.status).toBe(201)
    expect(res.body.task).toMatchObject({
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      dueDate: '2099-01-10',
      assignee: { id: member.user.id, name: member.user.name, username: member.user.username },
    })
    expect(JSON.stringify(res.body)).not.toContain('@example.com')
  })

  it('INT-TASK-03 : refuse une tache sans titre (400 avec le champ en erreur)', async () => {
    const res = await member.agent.post(base).send({ priority: 'HIGH' })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(res.body.error.fields.title).toBeDefined()
    expect(await prisma.task.count()).toBe(0)
  })

  // ---------- Retard ----------

  it('INT-TASK-04 : une echeance passee non terminee est en retard', async () => {
    const res = await member.agent.post(base).send({ title: 'T', dueDate: dayOffset(-1) })
    expect(res.body.task.overdue).toBe(true)
  })

  it('INT-TASK-05 : une echeance passee mais terminee n est pas en retard', async () => {
    const res = await member.agent
      .post(base)
      .send({ title: 'T', dueDate: dayOffset(-1), status: 'DONE' })
    expect(res.body.task.overdue).toBe(false)
  })

  it("INT-TASK-06 : une echeance aujourd'hui n est pas en retard", async () => {
    const res = await member.agent.post(base).send({ title: 'T', dueDate: dayOffset(0) })
    expect(res.body.task.overdue).toBe(false)
  })

  // ---------- Liste et detail ----------

  it('INT-TASK-07 : liste triee par echeance, les taches sans echeance a la fin', async () => {
    await member.agent.post(base).send({ title: 'Sans echeance' })
    await member.agent.post(base).send({ title: 'Mars', dueDate: '2099-03-01' })
    await member.agent.post(base).send({ title: 'Janvier', dueDate: '2099-01-01' })

    const res = await member.agent.get(base)

    expect(res.status).toBe(200)
    expect(res.body.tasks.map((t: { title: string }) => t.title)).toEqual([
      'Janvier',
      'Mars',
      'Sans echeance',
    ])
  })

  it('INT-TASK-08 : un projet sans tache renvoie une liste vide', async () => {
    const res = await member.agent.get(base)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ tasks: [] })
  })

  it('INT-TASK-09 : la liste ne contient que les taches de ce projet', async () => {
    const other = await admin.agent.post('/api/projects').send({ name: 'Autre' })
    await admin.agent
      .post(`/api/projects/${other.body.project.id}/tasks`)
      .send({ title: 'Ailleurs' })
    await admin.agent.post(base).send({ title: 'Ici' })

    const res = await admin.agent.get(base)

    expect(res.body.tasks).toHaveLength(1)
    expect(res.body.tasks[0].title).toBe('Ici')
  })

  it("INT-TASK-10 : un MEMBER consulte le detail d'une tache", async () => {
    const created = await admin.agent.post(base).send({ title: 'Detail' })

    const res = await member.agent.get(`${base}/${created.body.task.id}`)

    expect(res.status).toBe(200)
    expect(res.body.task).toEqual(created.body.task)
  })

  // ---------- Securite ----------

  it('SEC-TASK-01 : sans session, creation et liste sont refusees (401)', async () => {
    const create = await request(app).post(base).send({ title: 'T' })
    const list = await request(app).get(base)

    expect(create.status).toBe(401)
    expect(list.status).toBe(401)
    expect(await prisma.task.count()).toBe(0)
  })

  it('SEC-TASK-02 : un non-membre ne voit pas les taches (404 PROJECT_NOT_FOUND)', async () => {
    await admin.agent.post(base).send({ title: 'Secret' })

    const res = await outsider.agent.get(base)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('PROJECT_NOT_FOUND')
    expect(JSON.stringify(res.body)).not.toContain('Secret')
  })

  it('SEC-TASK-03 : un non-membre ne peut pas creer de tache (404, rien en base)', async () => {
    const res = await outsider.agent.post(base).send({ title: 'Intrusion' })

    expect(res.status).toBe(404)
    expect(await prisma.task.count()).toBe(0)
  })

  it('SEC-TASK-04 : refuse un responsable qui n est pas membre du projet', async () => {
    const res = await admin.agent.post(base).send({ title: 'T', assigneeId: outsider.user.id })

    expect(res.status).toBe(400)
    expect(res.body.error).toEqual({
      code: 'ASSIGNEE_NOT_MEMBER',
      message: 'Le responsable doit etre membre du projet',
    })
    expect(await prisma.task.count()).toBe(0)
  })

  it("SEC-TASK-05 : une tache d'un autre projet est introuvable via ce projet (IDOR)", async () => {
    // L'admin est membre des deux projets : seule la verification du projet le bloque
    const other = await admin.agent.post('/api/projects').send({ name: 'Autre' })
    const foreign = await admin.agent
      .post(`/api/projects/${other.body.project.id}/tasks`)
      .send({ title: 'Ailleurs' })

    const res = await admin.agent.get(`${base}/${foreign.body.task.id}`)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('TASK_NOT_FOUND')
  })

  it('SEC-TASK-06 : un identifiant de tache mal forme renvoie 404', async () => {
    const res = await member.agent.get(`${base}/pas-un-uuid`)
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('TASK_NOT_FOUND')
  })

  it('SEC-TASK-07 : creatorId et projectId envoyes dans le corps sont ignores', async () => {
    const other = await outsider.agent.post('/api/projects').send({ name: 'Cible' })

    const res = await member.agent.post(base).send({
      title: 'T',
      creatorId: admin.user.id,
      projectId: other.body.project.id,
    })

    expect(res.status).toBe(201)
    expect(res.body.task.creator.id).toBe(member.user.id)
    expect(res.body.task.project.id).toBe(projectId)
  })

  // ---------- Modification ----------

  const createTask = async (agent = admin.agent, body: Record<string, unknown> = {}) =>
    (await agent.post(base).send({ title: 'Tache', ...body })).body.task

  it('INT-TASK-11 : changer seulement le statut ne touche pas aux autres champs', async () => {
    const task = await createTask(admin.agent, { priority: 'HIGH', assigneeId: member.user.id })

    const res = await member.agent.patch(`${base}/${task.id}`).send({ status: 'DONE' })

    expect(res.status).toBe(200)
    expect(res.body.task).toMatchObject({
      status: 'DONE',
      priority: 'HIGH',
      title: 'Tache',
      assignee: { id: member.user.id },
    })
  })

  it('INT-TASK-12 : une modification met a jour updatedAt mais pas createdAt', async () => {
    const task = await createTask()
    // On recule updatedAt pour que la comparaison ne depende pas de la vitesse du test
    await prisma.task.update({
      where: { id: task.id },
      data: { updatedAt: new Date('2020-01-01') },
    })

    const res = await admin.agent.patch(`${base}/${task.id}`).send({ title: 'Renommee' })

    expect(new Date(res.body.task.updatedAt).getFullYear()).toBeGreaterThan(2020)
    expect(res.body.task.createdAt).toBe(task.createdAt)
  })

  it('INT-TASK-13 : null efface la description, l echeance et le responsable', async () => {
    const task = await createTask(admin.agent, {
      description: 'Texte',
      dueDate: '2099-01-01',
      assigneeId: member.user.id,
    })

    const res = await admin.agent
      .patch(`${base}/${task.id}`)
      .send({ description: null, dueDate: null, assigneeId: null })

    expect(res.status).toBe(200)
    expect(res.body.task).toMatchObject({ description: null, dueDate: null, assignee: null })
  })

  it('INT-TASK-14 : reassigne une tache a un autre membre du projet', async () => {
    const task = await createTask(admin.agent, { assigneeId: admin.user.id })

    const res = await admin.agent.patch(`${base}/${task.id}`).send({ assigneeId: member.user.id })

    expect(res.status).toBe(200)
    expect(res.body.task.assignee.id).toBe(member.user.id)
  })

  it('INT-TASK-15 : le retard suit les modifications d echeance et de statut', async () => {
    const task = await createTask()

    const late = await admin.agent.patch(`${base}/${task.id}`).send({ dueDate: dayOffset(-3) })
    const done = await admin.agent.patch(`${base}/${task.id}`).send({ status: 'DONE' })

    expect(late.body.task.overdue).toBe(true)
    expect(done.body.task.overdue).toBe(false)
  })

  it('INT-TASK-16 : refuse une modification vide (400)', async () => {
    const task = await createTask()

    const res = await admin.agent.patch(`${base}/${task.id}`).send({})

    expect(res.status).toBe(400)
    expect(res.body.error.message).toBe('Au moins un champ doit etre modifie')
  })

  // ---------- Suppression ----------

  it("INT-TASK-17 : un ADMIN supprime la tache d'un autre membre", async () => {
    const task = await createTask(member.agent)

    const res = await admin.agent.delete(`${base}/${task.id}`)

    expect(res.status).toBe(204)
    expect(await prisma.task.count()).toBe(0)
  })

  it('INT-TASK-18 : un MEMBER supprime une tache qu il a creee', async () => {
    const task = await createTask(member.agent)

    const res = await member.agent.delete(`${base}/${task.id}`)

    expect(res.status).toBe(204)
    expect(await prisma.task.count()).toBe(0)
  })

  it('INT-TASK-19 : une tache supprimee est introuvable ensuite', async () => {
    const task = await createTask()
    await admin.agent.delete(`${base}/${task.id}`)

    const res = await admin.agent.get(`${base}/${task.id}`)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('TASK_NOT_FOUND')
  })

  // ---------- Securite modification / suppression ----------

  it("SEC-TASK-08 : un MEMBER ne supprime pas la tache d'un autre (403, tache conservee)", async () => {
    const task = await createTask(admin.agent)

    const res = await member.agent.delete(`${base}/${task.id}`)

    expect(res.status).toBe(403)
    expect(res.body.error).toEqual({
      code: 'FORBIDDEN',
      message: 'Seul un administrateur ou le createur peut supprimer cette tache',
    })
    expect(await prisma.task.count()).toBe(1)
  })

  it('SEC-TASK-09 : un non-membre ne modifie ni ne supprime une tache (404)', async () => {
    const task = await createTask()

    const patch = await outsider.agent.patch(`${base}/${task.id}`).send({ title: 'Pirate' })
    const del = await outsider.agent.delete(`${base}/${task.id}`)

    expect(patch.status).toBe(404)
    expect(del.status).toBe(404)
    const stored = await prisma.task.findUnique({ where: { id: task.id } })
    expect(stored?.title).toBe('Tache')
  })

  it('SEC-TASK-10 : refuse d assigner une tache a un non-membre (tache inchangee)', async () => {
    const task = await createTask(admin.agent, { assigneeId: member.user.id })

    const res = await admin.agent.patch(`${base}/${task.id}`).send({ assigneeId: outsider.user.id })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('ASSIGNEE_NOT_MEMBER')
    const stored = await prisma.task.findUnique({ where: { id: task.id } })
    expect(stored?.assigneeId).toBe(member.user.id)
  })

  it("SEC-TASK-11 : on ne modifie pas la tache d'un autre projet via ce projet (IDOR)", async () => {
    const other = await admin.agent.post('/api/projects').send({ name: 'Autre' })
    const otherBase = `/api/projects/${other.body.project.id}/tasks`
    const foreign = (await admin.agent.post(otherBase).send({ title: 'Ailleurs' })).body.task

    const res = await admin.agent.patch(`${base}/${foreign.id}`).send({ title: 'Pirate' })

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('TASK_NOT_FOUND')
    const stored = await prisma.task.findUnique({ where: { id: foreign.id } })
    expect(stored?.title).toBe('Ailleurs')
  })

  it("SEC-TASK-12 : on ne supprime pas la tache d'un autre projet via ce projet (IDOR)", async () => {
    const other = await admin.agent.post('/api/projects').send({ name: 'Autre' })
    const otherBase = `/api/projects/${other.body.project.id}/tasks`
    const foreign = (await admin.agent.post(otherBase).send({ title: 'Ailleurs' })).body.task

    const res = await admin.agent.delete(`${base}/${foreign.id}`)

    expect(res.status).toBe(404)
    expect(await prisma.task.findUnique({ where: { id: foreign.id } })).not.toBeNull()
  })

  it('SEC-TASK-13 : un PATCH ne peut pas deplacer une tache dans un autre projet', async () => {
    const task = await createTask()
    const other = await admin.agent.post('/api/projects').send({ name: 'Autre' })

    // projectId est retire par Zod : il ne reste rien a modifier -> 400
    const res = await admin.agent
      .patch(`${base}/${task.id}`)
      .send({ projectId: other.body.project.id })

    expect(res.status).toBe(400)
    const stored = await prisma.task.findUnique({ where: { id: task.id } })
    expect(stored?.projectId).toBe(projectId)
  })
})
