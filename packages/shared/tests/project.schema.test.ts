import { describe, expect, it } from 'vitest'
import {
  addMemberSchema,
  createProjectSchema,
  projectMessages,
  updateMemberRoleSchema,
  updateProjectSchema,
} from '../src'

describe('createProjectSchema', () => {
  it('UNIT-PROJ-01 : accepte un projet avec seulement un nom', () => {
    expect(createProjectSchema.safeParse({ name: 'Refonte du site' }).success).toBe(true)
  })

  it('UNIT-PROJ-02 : accepte un projet complet et retire les espaces du nom', () => {
    const result = createProjectSchema.parse({
      name: '  Refonte du site ',
      description: 'Nouvelle version',
      endDate: '2027-03-31',
    })
    expect(result).toEqual({
      name: 'Refonte du site',
      description: 'Nouvelle version',
      endDate: '2027-03-31',
    })
  })

  it('UNIT-PROJ-03 : refuse un nom compose uniquement d espaces', () => {
    const result = createProjectSchema.safeParse({ name: '   ' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(projectMessages.nameRequired)
  })

  it('UNIT-PROJ-04 : accepte un nom de 100 caracteres (limite haute)', () => {
    expect(createProjectSchema.safeParse({ name: 'a'.repeat(100) }).success).toBe(true)
  })

  it('UNIT-PROJ-05 : refuse un nom de 101 caracteres', () => {
    const result = createProjectSchema.safeParse({ name: 'a'.repeat(101) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(projectMessages.nameTooLong)
  })

  it('UNIT-PROJ-06 : une description vide devient null', () => {
    const result = createProjectSchema.parse({ name: 'Projet', description: '   ' })
    expect(result.description).toBeNull()
  })

  it('UNIT-PROJ-07 : refuse une description de 2001 caracteres', () => {
    const result = createProjectSchema.safeParse({ name: 'Projet', description: 'a'.repeat(2001) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(projectMessages.descriptionTooLong)
  })

  it.each(['2027-02-30', '2027-02-29', '2027-3-31', '2027-03-31T00:00:00Z', 'demain'])(
    'UNIT-PROJ-08 : refuse une date de fin invalide (%s)',
    (endDate) => {
      const result = createProjectSchema.safeParse({ name: 'Projet', endDate })
      expect(result.success).toBe(false)
      expect(result.error?.issues[0].message).toBe(projectMessages.endDateInvalid)
    },
  )

  it('UNIT-PROJ-09 : accepte le 29 fevrier d une annee bissextile', () => {
    expect(createProjectSchema.safeParse({ name: 'Projet', endDate: '2028-02-29' }).success).toBe(
      true,
    )
  })
})

describe('updateProjectSchema', () => {
  it('UNIT-PROJ-10 : refuse un objet vide', () => {
    const result = updateProjectSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(projectMessages.updateEmpty)
  })

  it('UNIT-PROJ-11 : accepte endDate a null pour effacer la date de fin', () => {
    const result = updateProjectSchema.parse({ endDate: null })
    expect(result).toEqual({ endDate: null })
  })
})

describe('addMemberSchema et updateMemberRoleSchema', () => {
  it('UNIT-PROJ-12 : role MEMBER par defaut et pseudo normalise', () => {
    const result = addMemberSchema.parse({ username: '  Lea_D ' })
    expect(result).toEqual({ username: 'lea_d', role: 'MEMBER' })
  })

  it('UNIT-PROJ-13 : refuse un role en minuscules', () => {
    const result = addMemberSchema.safeParse({ username: 'lea_d', role: 'admin' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(projectMessages.roleInvalid)
  })

  it('UNIT-PROJ-14 : changement de role sans role -> refuse', () => {
    const result = updateMemberRoleSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['role'])
  })
})
