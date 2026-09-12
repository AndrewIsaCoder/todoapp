import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'
import { connectedUserIds } from '../realtime/hub.js'
import {
  activityFeed,
  listUsers,
  overview,
  revokeAllSessions,
  setAdmin,
  userDetail
} from '../services/admin.js'

/**
 * Panoul de administrare: conturi, prezență și ce se face în aplicație.
 * Fiecare rută cere un cont autentificat cu drept de administrator.
 */
export const adminRouter = Router()

adminRouter.use(requireAuth, requireAdmin)

const clamp = (value, min, max, fallback) => Math.min(Math.max(Number(value) || fallback, min), max)

adminRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const days = clamp(req.query.days, 7, 90, 30)
    res.json(await overview({ days, connected: connectedUserIds() }))
  })
)

adminRouter.get(
  '/users',
  asyncHandler(async (req, res) => {
    res.json(
      await listUsers({
        search: typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '',
        sort: typeof req.query.sort === 'string' ? req.query.sort : 'newest',
        filter: typeof req.query.filter === 'string' ? req.query.filter : 'all',
        limit: clamp(req.query.limit, 1, 200, 50),
        offset: Math.max(Number(req.query.offset) || 0, 0),
        connected: connectedUserIds()
      })
    )
  })
)

adminRouter.get(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    res.json(await userDetail(req.params.userId, { connected: connectedUserIds() }))
  })
)

adminRouter.patch(
  '/users/:userId',
  asyncHandler(async (req, res) => {
    const { isAdmin } = parse(schemas.adminUserUpdate, req.body)
    await setAdmin(req.user.id, req.params.userId, isAdmin)

    res.json(await userDetail(req.params.userId, { connected: connectedUserIds() }))
  })
)

adminRouter.delete(
  '/users/:userId/sessions',
  asyncHandler(async (req, res) => {
    const revoked = await revokeAllSessions(req.user.id, req.params.userId)
    res.json({ revoked, ...(await userDetail(req.params.userId, { connected: connectedUserIds() })) })
  })
)

adminRouter.get(
  '/activity',
  asyncHandler(async (req, res) => {
    res.json({ activity: await activityFeed({ limit: clamp(req.query.limit, 1, 200, 50) }) })
  })
)
