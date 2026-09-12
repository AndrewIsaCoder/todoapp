import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { recordHeartbeat } from '../services/presence.js'
import {
  authenticate,
  changePassword,
  createUser,
  setOnboarded,
  toPublicUser,
  updatePreferences,
  updateProfile
} from '../services/users.js'
import {
  issueSession,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  revokeSessionById,
  rotateSession
} from '../services/sessions.js'

export const authRouter = Router()

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.register, req.body)
    const user = await createUser(data)
    const tokens = await issueSession(user, req.headers['user-agent'])

    res.status(201).json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.login, req.body)
    const user = await authenticate(data)
    const tokens = await issueSession(user, req.headers['user-agent'])

    res.json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { user, tokens } = await rotateSession(req.body?.refreshToken, req.headers['user-agent'])
    res.json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await revokeSession(req.body?.refreshToken)
    res.status(204).end()
  })
)

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

/* ---------------------------------------------------------------
   Profil, preferințe și securitate
--------------------------------------------------------------- */
authRouter.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const changes = parse(schemas.profile, req.body)
    const user = await updateProfile(req.user.id, changes)

    res.json({ user: toPublicUser(user) })
  })
)

authRouter.patch(
  '/preferences',
  requireAuth,
  asyncHandler(async (req, res) => {
    const patch = parse(schemas.preferences, req.body)
    const preferences = await updatePreferences(req.user.id, patch)

    res.json({ preferences })
  })
)

authRouter.post(
  '/onboarding',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { completed } = parse(schemas.onboarding, req.body ?? {})
    const user = await setOnboarded(req.user.id, completed)

    res.json({ user: toPublicUser(user) })
  })
)

/**
 * Schimbarea parolei închide celelalte sesiuni, dar o păstrează pe cea curentă:
 * altfel utilizatorul ar fi deconectat exact din locul în care tocmai a lucrat.
 */
authRouter.post(
  '/password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parse(schemas.password, req.body)
    await changePassword(req.user.id, data)
    await revokeOtherSessions(req.user.id, req.sessionId)

    res.json({ sessions: await listSessions(req.user.id, req.sessionId) })
  })
)

/**
 * Semnalul de prezență: clientul îl trimite la schimbarea paginii și o dată pe
 * minut cât fila e vizibilă. De aici vin „online acum” și paginile folosite.
 */
authRouter.post(
  '/heartbeat',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parse(schemas.heartbeat, req.body ?? {})
    await recordHeartbeat(req.user.id, data)
    res.status(204).end()
  })
)

authRouter.get(
  '/sessions',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ sessions: await listSessions(req.user.id, req.sessionId) })
  })
)

authRouter.delete(
  '/sessions/:sessionId',
  requireAuth,
  asyncHandler(async (req, res) => {
    await revokeSessionById(req.user.id, req.params.sessionId)
    res.json({ sessions: await listSessions(req.user.id, req.sessionId) })
  })
)
