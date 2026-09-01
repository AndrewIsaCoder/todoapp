import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import {
  agenda,
  calendar,
  dailySeries,
  normaliseToday,
  overview,
  shiftDay,
  streakFrom,
  timeEntries
} from '../services/insights.js'
import { requireMembership } from '../services/projects.js'
import { getTask, logFocusSession } from '../services/tasks.js'

/**
 * Rutele personale, care nu aparțin unui singur proiect: panoul de start,
 * agenda, calendarul, statisticile și jurnalul sesiunilor de lucru.
 *
 * Ziua curentă vine de la client (`?today=AAAA-LL-ZZ`), pentru că serverul nu
 * știe fusul orar al utilizatorului; dacă lipsește, se folosește data UTC.
 */
export const meRouter = Router()

meRouter.use(requireAuth)

meRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    res.json(await overview(req.user.id, req.query.today))
  })
)

meRouter.get(
  '/agenda',
  asyncHandler(async (req, res) => {
    res.json(await agenda(req.user.id, req.query.today))
  })
)

meRouter.get(
  '/calendar',
  asyncHandler(async (req, res) => {
    const today = normaliseToday(req.query.today)
    const from = normaliseToday(req.query.from) === req.query.from ? req.query.from : shiftDay(today, -31)
    const to = normaliseToday(req.query.to) === req.query.to ? req.query.to : shiftDay(today, 62)

    res.json({ from, to, tasks: await calendar(req.user.id, from, to) })
  })
)

meRouter.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 120)
    const series = await dailySeries(req.user.id, req.query.today, days)

    res.json({
      days,
      series,
      streak: streakFrom(series),
      totals: {
        completed: series.reduce((sum, entry) => sum + entry.completed, 0),
        focusSeconds: series.reduce((sum, entry) => sum + entry.focusSeconds, 0),
        sessions: series.reduce((sum, entry) => sum + entry.sessions, 0)
      }
    })
  })
)

meRouter.get(
  '/time',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100)
    res.json({ entries: await timeEntries(req.user.id, limit) })
  })
)

/** Închide o sesiune de pomodoro; sarcina este opțională. */
meRouter.post(
  '/focus',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.focusSession, req.body)

    // Timpul poate ajunge pe o sarcină doar dacă utilizatorul lucrează în proiectul ei.
    if (data.taskId) {
      const target = await getTask(data.taskId)
      await requireMembership(target.projectId, req.user.id, 'editor')
    }

    const task = await logFocusSession(req.user.id, data)

    res.status(201).json({ task, entries: await timeEntries(req.user.id, 30) })
  })
)
