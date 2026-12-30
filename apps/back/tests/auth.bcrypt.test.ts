import { describe, expect, it } from 'vitest'
import { bcryptRounds } from '../src/modules/auth/auth.service'

describe('bcryptRounds', () => {
  it('UNIT-AUTH-33 : 12 tours en production, meme si BCRYPT_ROUNDS est defini', () => {
    expect(bcryptRounds({ NODE_ENV: 'production', BCRYPT_ROUNDS: '4' })).toBe(12)
    expect(bcryptRounds({})).toBe(12)
  })

  it('UNIT-AUTH-34 : BCRYPT_ROUNDS est pris en compte uniquement en test', () => {
    expect(bcryptRounds({ NODE_ENV: 'test', BCRYPT_ROUNDS: '4' })).toBe(4)
    expect(bcryptRounds({ NODE_ENV: 'test' })).toBe(12)
  })
})
