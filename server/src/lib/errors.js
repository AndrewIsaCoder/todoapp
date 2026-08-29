/** Eroare cu status HTTP, aruncată din rute și servicii. */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.details = details
  }

  static badRequest(message = 'Cerere invalidă', details) {
    return new HttpError(400, 'bad_request', message, details)
  }

  static unauthorized(message = 'Autentificare necesară') {
    return new HttpError(401, 'unauthorized', message)
  }

  static forbidden(message = 'Nu ai acces la această resursă') {
    return new HttpError(403, 'forbidden', message)
  }

  static notFound(message = 'Resursa nu a fost găsită') {
    return new HttpError(404, 'not_found', message)
  }

  static conflict(message = 'Resursa există deja') {
    return new HttpError(409, 'conflict', message)
  }
}

/** Împachetează un handler async ca erorile să ajungă în middleware-ul de erori. */
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}
