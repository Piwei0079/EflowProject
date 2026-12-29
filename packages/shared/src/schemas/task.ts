import { z } from 'zod'

export const taskMessages = {
  titleRequired: 'Le titre est obligatoire',
  titleTooLong: 'Le titre ne doit pas depasser 200 caracteres',
  descriptionTooLong: 'La description ne doit pas depasser 5000 caracteres',
  statusInvalid: 'Le statut doit etre TODO, IN_PROGRESS ou DONE',
  priorityInvalid: 'La priorite doit etre LOW, NORMAL ou HIGH',
  dueDateInvalid: "La date d'echeance doit etre une date valide (AAAA-MM-JJ)",
  assigneeInvalid: 'Le responsable est invalide',
  updateEmpty: 'Au moins un champ doit etre modifie',
  projectIdInvalid: 'Le projet est invalide',
  dateFilterInvalid: 'La date doit etre une date valide (AAAA-MM-JJ)',
  dueRangeInvalid: 'La date de debut doit etre avant la date de fin',
  overdueInvalid: 'Le filtre retard doit valoir true ou false',
  searchRequired: 'La recherche ne peut pas etre vide',
  searchTooLong: 'La recherche ne doit pas depasser 100 caracteres',
} as const

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE'], taskMessages.statusInvalid)
export const taskPrioritySchema = z.enum(['LOW', 'NORMAL', 'HIGH'], taskMessages.priorityInvalid)

const titleSchema = z
  .string(taskMessages.titleRequired)
  .trim()
  .min(1, taskMessages.titleRequired)
  .max(200, taskMessages.titleTooLong)

// Une description vide ou faite d'espaces est enregistree comme "pas de description"
const descriptionSchema = z
  .string()
  .trim()
  .max(5000, taskMessages.descriptionTooLong)
  .transform((value) => (value === '' ? null : value))
  .nullable()

// Une date passee est acceptee : la tache sera simplement en retard
const dueDateSchema = z.iso.date(taskMessages.dueDateInvalid).nullable()

const assigneeIdSchema = z.uuid(taskMessages.assigneeInvalid).nullable()

export const createTaskSchema = z.object({
  title: titleSchema,
  description: descriptionSchema.optional(),
  priority: taskPrioritySchema.default('NORMAL'),
  status: taskStatusSchema.default('TODO'),
  dueDate: dueDateSchema.optional(),
  assigneeId: assigneeIdSchema.optional(),
})

// Pas de valeurs par defaut ici : un PATCH { status } ne doit pas remettre la priorite a NORMAL
export const updateTaskSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    priority: taskPrioritySchema.optional(),
    status: taskStatusSchema.optional(),
    dueDate: dueDateSchema.optional(),
    assigneeId: assigneeIdSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: taskMessages.updateEmpty,
  })

// Filtres de l'URL : tout arrive en texte. Un parametre repete (?status=A&status=B)
// arrive en tableau et est refuse.
const dateFilterSchema = z.iso.date(taskMessages.dateFilterInvalid)

export const taskQuerySchema = z
  .object({
    projectId: z.uuid(taskMessages.projectIdInvalid).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assigneeId: z
      .union([
        z.enum(['me', 'none'], taskMessages.assigneeInvalid),
        z.uuid(taskMessages.assigneeInvalid),
      ])
      .optional(),
    dueAfter: dateFilterSchema.optional(),
    dueBefore: dateFilterSchema.optional(),
    overdue: z
      .enum(['true', 'false'], taskMessages.overdueInvalid)
      .transform((value) => value === 'true')
      .optional(),
    q: z
      .string()
      .trim()
      .min(1, taskMessages.searchRequired)
      .max(100, taskMessages.searchTooLong)
      .optional(),
  })
  // Des dates AAAA-MM-JJ se comparent correctement en texte
  .refine((data) => !data.dueAfter || !data.dueBefore || data.dueAfter <= data.dueBefore, {
    message: taskMessages.dueRangeInvalid,
    path: ['dueAfter'],
  })

export type TaskStatus = z.infer<typeof taskStatusSchema>
export type TaskPriority = z.infer<typeof taskPrioritySchema>
export type CreateTaskInput = z.infer<typeof createTaskSchema>
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>
export type TaskQuery = z.infer<typeof taskQuerySchema>
