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
    const user = createUser(data)
    const tokens = issueSession(user, req.headers['user-agent'])

    res.status(201).json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.login, req.body)
    const user = authenticate(data)
    const tokens = issueSession(user, req.headers['user-agent'])

    res.json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { user, tokens } = rotateSession(req.body?.refreshToken, req.headers['user-agent'])
    res.json({ user: toPublicUser(user), ...tokens })
  })
)

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    revokeSession(req.body?.refreshToken)
    res.status(204).end()
  })
)

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})
