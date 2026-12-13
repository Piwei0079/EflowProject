import { describe, expect, it } from 'vitest'
import {
  authMessages,
  loginSchema,
  registerSchema,
  changePasswordSchema,
  updateMeSchema,
  usernameSchema,
} from '../src'

const valid = {
  name: 'kevin',
  username: 'kevin_m',
  email: 'kevin@example.com',
  password: 'Kwhbfc6%?dfY',
}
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
    const { email: _email, ...sansEmail } = valid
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

describe('updateMeSchema', () => {
  it('UNIT-AUTH-16 : accepte uniquement le nom', () => {
    const result = updateMeSchema.safeParse({ name: 'Kevin Martin' })
    expect(result.success).toBe(true)
  })

  it("UNIT-AUTH-17 : accepte uniquement l'email et le normalise", () => {
    const result = updateMeSchema.parse({ email: '  Kevin.Martin@Example.COM ' })
    expect(result.email).toBe('kevin.martin@example.com')
  })

  it('UNIT-AUTH-18 : refuse un objet vide', () => {
    const result = updateMeSchema.safeParse({})
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.updateEmpty)
  })

  it('UNIT-AUTH-19 : refuse un nom de 101 caracteres', () => {
    const result = updateMeSchema.safeParse({ name: 'a'.repeat(101) })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.nameTooLong)
  })

  it('UNIT-AUTH-20 : ignore les champs non modifiables (password, id)', () => {
    const result = updateMeSchema.parse({ name: 'Kevin', password: 'Hack1234567!', id: 'x' })
    expect(result).toEqual({ name: 'Kevin' })
  })
})

describe('changePasswordSchema', () => {
  const validChange = { currentPassword: valid.password, newPassword: 'N0uveau-mot-de-passe' }

  it('UNIT-AUTH-21 : accepte un changement valide', () => {
    expect(changePasswordSchema.safeParse(validChange).success).toBe(true)
  })

  it('UNIT-AUTH-22 : refuse un nouveau mot de passe qui ne respecte pas les regles', () => {
    const result = changePasswordSchema.safeParse({ ...validChange, newPassword: 'abcdef1etuhrtj' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['newPassword'])
    expect(result.error?.issues[0].message).toBe(authMessages.passwordNoSpecial)
  })

  it("UNIT-AUTH-23 : refuse un nouveau mot de passe identique a l'actuel", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: validChange.newPassword,
      newPassword: validChange.newPassword,
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['newPassword'])
    expect(result.error?.issues[0].message).toBe(authMessages.passwordUnchanged)
  })

  it('UNIT-AUTH-24 : refuse un mot de passe actuel vide', () => {
    const result = changePasswordSchema.safeParse({ ...validChange, currentPassword: '' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['currentPassword'])
    expect(result.error?.issues[0].message).toBe(authMessages.passwordRequired)
  })
})

describe('usernameSchema', () => {
  it('UNIT-AUTH-25 : normalise le pseudo (espaces et majuscules)', () => {
    expect(usernameSchema.parse('  Kevin_M ')).toBe('kevin_m')
  })

  it('UNIT-AUTH-26 : accepte un pseudo de 3 caracteres (limite basse)', () => {
    expect(usernameSchema.safeParse('abc').success).toBe(true)
  })

  it('UNIT-AUTH-27 : refuse un pseudo de 2 caracteres', () => {
    const result = usernameSchema.safeParse('ab')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.usernameTooShort)
  })

  it('UNIT-AUTH-28 : accepte un pseudo de 30 caracteres (limite haute)', () => {
    expect(usernameSchema.safeParse('a'.repeat(30)).success).toBe(true)
  })

  it('UNIT-AUTH-29 : refuse un pseudo de 31 caracteres', () => {
    const result = usernameSchema.safeParse('a'.repeat(31))
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe(authMessages.usernameTooLong)
  })

  it.each(['kevin martin', 'kevin@m', 'kevin.m', 'kevin_m!', 'k\u00e9vin'])(
    'UNIT-AUTH-30 : refuse les caracteres interdits (%s)',
    (username) => {
      const result = usernameSchema.safeParse(username)
      expect(result.success).toBe(false)
      expect(result.error?.issues[0].message).toBe(authMessages.usernameInvalid)
    },
  )

  it('UNIT-AUTH-31 : registerSchema refuse une inscription sans pseudo', () => {
    const { username: _username, ...withoutUsername } = valid
    const result = registerSchema.safeParse(withoutUsername)
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['username'])
  })

  it('UNIT-AUTH-32 : updateMeSchema accepte uniquement le pseudo', () => {
    expect(updateMeSchema.safeParse({ username: 'new_pseudo' }).success).toBe(true)
  })
})
