import { describe, expect, it } from 'vitest'
import { isOverdue } from '../src/modules/tasks/task.service'

const today = '2027-01-15'
const date = (value: string) => new Date(value)

describe('isOverdue', () => {
  it('UNIT-TASK-22 : une tache sans echeance n est jamais en retard', () => {
    expect(isOverdue(null, 'TODO', today)).toBe(false)
  })

  it('UNIT-TASK-23 : une echeance hier non terminee est en retard', () => {
    expect(isOverdue(date('2027-01-14'), 'IN_PROGRESS', today)).toBe(true)
  })

  it("UNIT-TASK-24 : une echeance aujourd'hui n est pas en retard (limite)", () => {
    expect(isOverdue(date('2027-01-15'), 'TODO', today)).toBe(false)
  })

  it('UNIT-TASK-25 : une tache terminee n est jamais en retard', () => {
    expect(isOverdue(date('2020-01-01'), 'DONE', today)).toBe(false)
  })
})
