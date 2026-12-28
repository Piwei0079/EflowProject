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
  updateEmpty: 'Au moins un champ doit etre modifie',
  passwordUnchanged: "Le nouveau mot de passe doit etre different de l'actuel",
  usernameRequired: 'Le pseudo est obligatoire',
  usernameTooShort: 'Le pseudo doit contenir au moins 3 caracteres',
  usernameTooLong: 'Le pseudo ne doit pas depasser 30 caracteres',
  usernameInvalid: 'Le pseudo ne peut contenir que des lettres, chiffres, _ et -',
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

export const nameSchema = z
  .string(authMessages.nameRequired)
  .trim()
  .min(1, authMessages.nameRequired)
  .max(100, authMessages.nameTooLong)

export const usernameSchema = z
  .string(authMessages.usernameRequired)
  .trim()
  .toLowerCase()
  .min(3, authMessages.usernameTooShort)
  .max(30, authMessages.usernameTooLong)
  .regex(/^[a-z0-9_-]+$/, authMessages.usernameInvalid)

export const registerSchema = z.object({
  name: nameSchema,
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string(authMessages.passwordRequired).min(1, authMessages.passwordRequired),
})

export const updateMeSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    username: usernameSchema.optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.email !== undefined || data.username !== undefined,
    {
      message: authMessages.updateEmpty,
    },
  )

export const changePasswordSchema = z
  .object({
    currentPassword: z.string(authMessages.passwordRequired).min(1, authMessages.passwordRequired),
    newPassword: passwordSchema,
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: authMessages.passwordUnchanged,
    path: ['newPassword'],
  })

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type UpdateMeInput = z.infer<typeof updateMeSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
