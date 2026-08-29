import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { authenticate, createUser, toPublicUser } from '../services/users.js'
import { issueSession, revokeSession, rotateSession } from '../services/sessions.js'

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
