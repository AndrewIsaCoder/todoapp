import { verifyToken } from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'
import { findUserById, toPublicUser } from '../services/users.js'
import { isSessionActive } from '../services/sessions.js'

/** Extrage și validează bearer token-ul; populează req.user. */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  const payload = verifyToken(token)
  if (!payload?.sub) {
    return next(HttpError.unauthorized('Token lipsă sau expirat'))
  }

  if (payload.sid && !isSessionActive(payload.sid)) {
    return next(HttpError.unauthorized('Sesiunea a fost închisă'))
  }

  const user = findUserById(payload.sub)
  if (!user) return next(HttpError.unauthorized('Utilizatorul nu mai există'))

  req.user = toPublicUser(user)
  req.sessionId = payload.sid ?? null
  next()
}
