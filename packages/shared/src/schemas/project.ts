import { z } from 'zod'
import { usernameSchema } from './auth'

export const projectMessages = {
  nameRequired: 'Le nom du projet est obligatoire',
  nameTooLong: 'Le nom du projet ne doit pas depasser 100 caracteres',
  descriptionTooLong: 'La description ne doit pas depasser 2000 caracteres',
  endDateInvalid: 'La date de fin doit etre une date valide (AAAA-MM-JJ)',
  updateEmpty: 'Au moins un champ doit etre modifie',
  roleInvalid: 'Le role doit etre ADMIN ou MEMBER',
} as const

export const projectRoleSchema = z.enum(['ADMIN', 'MEMBER'], projectMessages.roleInvalid)

const projectNameSchema = z
  .string(projectMessages.nameRequired)
  .trim()
  .min(1, projectMessages.nameRequired)
  .max(100, projectMessages.nameTooLong)

// Une description vide ou faite d'espaces est enregistree comme "pas de description"
const descriptionSchema = z
  .string()
  .trim()
  .max(2000, projectMessages.descriptionTooLong)
  .transform((value) => (value === '' ? null : value))
  .nullable()

const endDateSchema = z.iso.date(projectMessages.endDateInvalid).nullable()

export const createProjectSchema = z.object({
  name: projectNameSchema,
  description: descriptionSchema.optional(),
  endDate: endDateSchema.optional(),
})

export const updateProjectSchema = z
  .object({
    name: projectNameSchema.optional(),
    description: descriptionSchema.optional(),
    endDate: endDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.description !== undefined || data.endDate !== undefined,
    { message: projectMessages.updateEmpty },
  )

export const addMemberSchema = z.object({
  username: usernameSchema,
  role: projectRoleSchema.default('MEMBER'),
})

export const updateMemberRoleSchema = z.object({
  role: projectRoleSchema,
})

export type ProjectRole = z.infer<typeof projectRoleSchema>
export type CreateProjectInput = z.infer<typeof createProjectSchema>
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>
export type AddMemberInput = z.infer<typeof addMemberSchema>
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>
