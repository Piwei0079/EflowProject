import type { RequestHandler } from 'express'
import { z } from 'zod'
import { AppError } from '../lib/errors'

export function validate(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body)

    if (!result.success) {
      const { formErrors, fieldErrors } = z.flattenError(result.error)
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        formErrors[0] ?? 'Données invalides',
        fieldErrors as Record<string, string[]>,
      )
    }

    req.body = result.data
    next()
  }
}
