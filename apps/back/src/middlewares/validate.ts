import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../lib/errors'

// Valide des donnees (corps ou parametres d'URL) et renvoie le resultat type, ou leve une 400
export function parseOrThrow<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data)

  if (!result.success) {
    const { formErrors, fieldErrors } = z.flattenError(result.error)
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      formErrors[0] ?? 'Données invalides',
      fieldErrors as Record<string, string[]>,
    )
  }

  return result.data
}

export function validate(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = parseOrThrow(schema, req.body)
    next()
  }
}
