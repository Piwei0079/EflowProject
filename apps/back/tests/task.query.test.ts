import { describe, expect, it } from 'vitest'
import { buildTaskWhere, escapeLike } from '../src/modules/tasks/task-query'

describe('escapeLike', () => {
  it('UNIT-TASK-26 : echappe les jokers SQL % et _', () => {
    expect(escapeLike('50%')).toBe('50\\%')
    expect(escapeLike('mot_cle')).toBe('mot\\_cle')
  })

  it("UNIT-TASK-27 : echappe l'antislash et laisse le texte normal intact", () => {
    expect(escapeLike('a\\b')).toBe('a\\\\b')
    expect(escapeLike('Maquette accueil')).toBe('Maquette accueil')
  })
})

describe('buildTaskWhere', () => {
  it('UNIT-TASK-28 : sans filtre, limite toujours aux projets de l utilisateur', () => {
    expect(buildTaskWhere('u1', {}, '2027-01-15')).toEqual({
      AND: [{ project: { members: { some: { userId: 'u1' } } } }],
    })
  })

  it("UNIT-TASK-29 : assigneeId me devient l'utilisateur, none devient null", () => {
    const me = buildTaskWhere('u1', { assigneeId: 'me' }, '2027-01-15')
    const none = buildTaskWhere('u1', { assigneeId: 'none' }, '2027-01-15')
    expect(me.AND).toContainEqual({ assigneeId: 'u1' })
    expect(none.AND).toContainEqual({ assigneeId: null })
  })
})
