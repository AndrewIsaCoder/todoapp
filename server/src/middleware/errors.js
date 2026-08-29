import { HttpError } from '../lib/errors.js'
import { config } from '../config.js'

/** Rută inexistentă. */
export function notFoundHandler(req, res, next) {
  next(HttpError.notFound(`Ruta ${req.method} ${req.path} nu există`))
}

/** Transformă orice eroare într-un răspuns JSON consistent. */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  const isHttpError = error instanceof HttpError
  const status = isHttpError ? error.status : 500

  if (!isHttpError && config.env !== 'test') {
    console.error('[eroare neasteptata]', error)
  }

  res.status(status).json({
    error: {
      code: isHttpError ? error.code : 'internal_error',
      message: isHttpError ? error.message : 'A apărut o eroare neașteptată',
      ...(isHttpError && error.details ? { details: error.details } : {})
    }
  })
}
