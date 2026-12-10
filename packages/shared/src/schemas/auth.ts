import { z } from 'zod'

export const authMessages = {
  emailInvalid: 'Adresse e-mail invalide',
  nameRequired: 'Le nom est obligatoire',
  nameTooLong: 'Le nom ne doit pas depasser 100 caracteres',
  passwordRequired: 'Le mot de passe est obligatoire',
  passwordTooShort: 'Le mot de passe doit contenir au moins 12 caracteres',
  passwordTooLong: 'Le mot de passe ne doit pas depasser 72 caracteres',
  passwordNoLetter: 'Le mot de passe doit contenir au moins une lettre',
  passwordNoDigit: 'Le mot de passe doit contenir au moins un chiffre',
  passwordNoSpecial: 'Le mot de passe doit contenir au moins un caractere special',
} as const

export const emailSchema = z
  .string(authMessages.emailInvalid)
  .trim()
  .toLowerCase()
  .pipe(z.email(authMessages.emailInvalid))

export const passwordSchema = z
  .string(authMessages.passwordRequired)
  .min(12, authMessages.passwordTooShort)
  .max(72, authMessages.passwordTooLong)
  .regex(/[A-Za-z]/, authMessages.passwordNoLetter)
  .regex(/\d/, authMessages.passwordNoDigit)
  .regex(/[^A-Za-z0-9]/, authMessages.passwordNoSpecial)

export const registerSchema = z.object({
  name: z
    .string(authMessages.nameRequired)
    .trim()
    .min(1, authMessages.nameRequired)
    .max(100, authMessages.nameTooLong),
  email: emailSchema,
  password: passwordSchema,
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string(authMessages.passwordRequired).min(1, authMessages.passwordRequired),
})

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
