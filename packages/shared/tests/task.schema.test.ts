import { describe, expect, it } from 'vitest'
import { createTaskSchema, taskMessages, taskQuerySchema, updateTaskSchema } from '../src'

const uuid = '3c9a1f7e-2b4d-4e8a-9c6f-1d2e3f4a5b6c'

describe('createTaskSchema', () => {
  it('UNIT-TASK-01 : accepte un titre seul et applique les valeurs par defaut', () => {
    const result = createTaskSchema.parse({ title: 'Maquette' })
    expect(result).toEqual({ title: 'Maquette', priority: 'NORMAL', status: 'TODO' })
  })

  it('UNIT-TASK-02 : retire les espaces aux extremites du titre', () => {
    expect(createTaskSchema.parse({ title: '  Maquette ' }).title).toBe('Maquette')
  })

  it('UNIT-TASK-03 : refuse un titre absent', () => {
    const result = createTaskSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['title'])
    expect(result.error?.issues[0].message).toBe(taskMessages.titleRequired)
  })

  it("UNIT-TASK-04 : refuse un titre fait uniquement d'espaces", () => {
    const result = createTaskSchema.safeParse({ title: '   ' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.titleRequired)
  })

  it('UNIT-TASK-05 : accepte 200 caracteres et refuse 201 (limite haute du titre)', () => {
    expect(createTaskSchema.safeParse({ title: 'a'.repeat(200) }).success).toBe(true)
    const result = createTaskSchema.safeParse({ title: 'a'.repeat(201) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.titleTooLong)
  })

  it('UNIT-TASK-06 : transforme une description vide en null', () => {
    expect(createTaskSchema.parse({ title: 'T', description: '   ' }).description).toBeNull()
  })

  it('UNIT-TASK-07 : refuse une description de 5001 caracteres', () => {
    const result = createTaskSchema.safeParse({ title: 'T', description: 'a'.repeat(5001) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.descriptionTooLong)
  })

  it('UNIT-TASK-08 : refuse une priorite et un statut inconnus', () => {
    const result = createTaskSchema.safeParse({ title: 'T', priority: 'URGENT', status: 'BLOCKED' })
    expect(result.success).toBe(false)
    const messages = result.error?.issues.map((issue) => issue.message)
    expect(messages).toContain(taskMessages.priorityInvalid)
    expect(messages).toContain(taskMessages.statusInvalid)
  })

  it("UNIT-TASK-09 : refuse une date d'echeance inexistante (30 fevrier)", () => {
    const result = createTaskSchema.safeParse({ title: 'T', dueDate: '2027-02-30' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.dueDateInvalid)
  })

  it("UNIT-TASK-10 : accepte une date d'echeance passee", () => {
    expect(createTaskSchema.safeParse({ title: 'T', dueDate: '2020-01-01' }).success).toBe(true)
  })

  it('UNIT-TASK-11 : refuse un responsable qui n est pas un UUID, accepte null', () => {
    const result = createTaskSchema.safeParse({ title: 'T', assigneeId: 'kevin_m' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.assigneeInvalid)
    expect(createTaskSchema.safeParse({ title: 'T', assigneeId: null }).success).toBe(true)
  })
})

describe('updateTaskSchema', () => {
  it('UNIT-TASK-12 : refuse une modification vide', () => {
    const result = updateTaskSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.updateEmpty)
  })

  it("UNIT-TASK-13 : un changement de statut seul n'ajoute pas de valeurs par defaut", () => {
    expect(updateTaskSchema.parse({ status: 'DONE' })).toEqual({ status: 'DONE' })
  })

  it('UNIT-TASK-14 : accepte null pour effacer description, echeance et responsable', () => {
    const result = updateTaskSchema.parse({ description: null, dueDate: null, assigneeId: null })
    expect(result).toEqual({ description: null, dueDate: null, assigneeId: null })
  })
})

describe('taskQuerySchema', () => {
  it('UNIT-TASK-15 : accepte une requete sans filtre', () => {
    expect(taskQuerySchema.parse({})).toEqual({})
  })

  it('UNIT-TASK-16 : accepte tous les filtres combines et convertit overdue en booleen', () => {
    const result = taskQuerySchema.parse({
      projectId: uuid,
      status: 'TODO',
      priority: 'HIGH',
      assigneeId: 'me',
      dueAfter: '2027-01-01',
      dueBefore: '2027-01-31',
      overdue: 'true',
      q: ' maquette ',
    })
    expect(result.overdue).toBe(true)
    expect(result.q).toBe('maquette')
  })

  it('UNIT-TASK-17 : accepte assigneeId me, none ou un UUID et refuse le reste', () => {
    for (const assigneeId of ['me', 'none', uuid]) {
      expect(taskQuerySchema.safeParse({ assigneeId }).success).toBe(true)
    }
    const result = taskQuerySchema.safeParse({ assigneeId: 'moi' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.assigneeInvalid)
  })

  it('UNIT-TASK-18 : refuse un parametre repete (tableau)', () => {
    expect(taskQuerySchema.safeParse({ status: ['TODO', 'DONE'] }).success).toBe(false)
  })

  it('UNIT-TASK-19 : refuse dueAfter apres dueBefore, accepte deux dates egales', () => {
    const result = taskQuerySchema.safeParse({ dueAfter: '2027-02-01', dueBefore: '2027-01-31' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['dueAfter'])
    expect(result.error?.issues[0].message).toBe(taskMessages.dueRangeInvalid)
    expect(
      taskQuerySchema.safeParse({ dueAfter: '2027-01-31', dueBefore: '2027-01-31' }).success,
    ).toBe(true)
  })

  it('UNIT-TASK-20 : refuse une recherche vide ou de plus de 100 caracteres', () => {
    expect(taskQuerySchema.safeParse({ q: '   ' }).error?.issues[0].message).toBe(
      taskMessages.searchRequired,
    )
    expect(taskQuerySchema.safeParse({ q: 'a'.repeat(101) }).error?.issues[0].message).toBe(
      taskMessages.searchTooLong,
    )
  })

  it('UNIT-TASK-21 : refuse overdue different de true ou false', () => {
    const result = taskQuerySchema.safeParse({ overdue: 'yes' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(taskMessages.overdueInvalid)
  })
})
