import { describe, expect, it } from 'vitest'
import { addDays } from '../src/lib/dates'

describe('addDays', () => {
  it('UNIT-DATE-01 : passe correctement au mois et a l annee suivants', () => {
    expect(addDays('2027-01-15', 7)).toBe('2027-01-22')
    expect(addDays('2027-12-28', 7)).toBe('2028-01-04')
  })

  it('UNIT-DATE-02 : gere le 29 fevrier d une annee bissextile', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
  })

  it("UNIT-DATE-03 : ne decale pas d'un jour au passage a l'heure d'ete", () => {
    expect(addDays('2027-03-27', 1)).toBe('2027-03-28')
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  })
})
