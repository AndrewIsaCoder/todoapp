import { verifyToken } from '../lib/crypto.js'
import { asyncHandler, HttpError } from '../lib/errors.js'
import { findUserById, toPublicUser } from '../services/users.js'
import { isSessionActive } from '../services/sessions.js'
import { touchLastSeen } from '../services/presence.js'

/** Extrage și validează bearer token-ul; populează req.user. */
export const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  const payload = verifyToken(token)
  if (!payload?.sub) {
    return next(HttpError.unauthorized('Token lipsă sau expirat'))
  }

  if (payload.sid && !(await isSessionActive(payload.sid))) {
    return next(HttpError.unauthorized('Sesiunea a fost închisă'))
  }

  const user = await findUserById(payload.sub)
  if (!user) return next(HttpError.unauthorized('Utilizatorul nu mai există'))

  // Așteptat, nu lăsat în fundal: pe serverless funcția e înghețată după răspuns.
  await touchLastSeen(user.id)

  req.user = toPublicUser(user)
  req.sessionId = payload.sid ?? null
  next()
})

/** Doar pentru administratori. Se pune după `requireAuth`. */
export function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) {
    return next(HttpError.forbidden('Doar administratorii au acces la această secțiune'))
  }
  next()
}
