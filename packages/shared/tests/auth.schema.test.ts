import { describe, expect, it } from 'vitest'
import { authMessages, loginSchema, registerSchema } from '../src'

const valid = { name: 'kevin', email: 'kevin@example.com', password: 'Kwhbfc6%?dfY' }

describe('registerSchema', () => {
  it('UNIT-AUTH-01 : accepte une inscription valide', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true)
  })

  it("UNIT-AUTH-02 : normalise l'email (espaces et majuscules)", () => {
    const result = registerSchema.parse({ ...valid, email: '  kevin@Example.COM ' })
    expect(result.email).toBe('kevin@example.com')
  })

  it('UNIT-AUTH-03 : refuse un email sans @', () => {
    const result = registerSchema.safeParse({ ...valid, email: 'kevin.example.com' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['email'])
    expect(result.error?.issues[0].message).toBe(authMessages.emailInvalid)
  })

  it('UNIT-AUTH-04 : refuse un mot de passe de 11 caracteres (limite basse)', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'abcdef1)iwq' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.passwordTooShort)
  })

  it('UNIT-AUTH-05 : refuse un mot de passe de 73 caracteres (limite haute)', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'a'.repeat(71) + '1!' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.passwordTooLong)
  })

  it('UNIT-AUTH-06 : refuse un mot de passe sans caractere special', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'abcdef1etuhrtj' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.passwordNoSpecial)
  })

  it('UNIT-AUTH-07 : refuse un nom vide', () => {
    const result = registerSchema.safeParse({ ...valid, name: '' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['name'])
    expect(result.error?.issues[0].message).toBe(authMessages.nameRequired)
  })

  it('UNIT-AUTH-08 : accepte un mot de passe de 12 caracteres (limite basse)', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'Abcdefgh12!x' })
    expect(result.success).toBe(true)
  })

  it('UNIT-AUTH-09 : accepte un mot de passe de 72 caracteres (limite haute)', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'a'.repeat(70) + '1!' })
    expect(result.success).toBe(true)
  })

  it('UNIT-AUTH-10 : refuse un mot de passe sans chiffre', () => {
    const result = registerSchema.safeParse({ ...valid, password: 'Abcdefghijk!' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.passwordNoDigit)
  })

  it('UNIT-AUTH-11 : refuse un mot de passe sans lettre', () => {
    const result = registerSchema.safeParse({ ...valid, password: '123456789012!' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.passwordNoLetter)
  })

  it('UNIT-AUTH-12 : refuse un nom compose uniquement d espaces', () => {
    const result = registerSchema.safeParse({ ...valid, name: '   ' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['name'])
    expect(result.error?.issues[0].message).toBe(authMessages.nameRequired)
  })

  it('UNIT-AUTH-13 : refuse si un champ est absent', () => {
    const sansEmail = { name: valid.name, password: valid.password }
    const result = registerSchema.safeParse(sansEmail)
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['email'])
  })
})

describe('loginSchema', () => {
  it('UNIT-AUTH-14 : refuse un email vide', () => {
    const result = loginSchema.safeParse({ email: '', password: 'abc' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['email'])
    expect(result.error?.issues[0].message).toBe(authMessages.emailInvalid)
  })

  it("UNIT-AUTH-15 : accepte un mot de passe qui ne respecte pas les regles d'inscription", () => {
    const result = loginSchema.safeParse({ email: valid.email, password: 'abc' })
    expect(result.success).toBe(true)
  })
})
