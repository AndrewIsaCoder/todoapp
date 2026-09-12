import { config } from '../config.js'
import { all, get, run } from '../db/index.js'
import { HttpError } from '../lib/errors.js'
import { normaliseToday, shiftDay } from './insights.js'
import { ONLINE_WINDOW_MS } from './presence.js'
import { listSessions } from './sessions.js'
import { findUserById, isConfiguredAdmin } from './users.js'

/**
 * Rapoartele panoului de administrare.
 *
 * Toate zilele sunt în UTC, ca în restul jurnalelor. Interogările folosesc
 * subinterogări per utilizator: sunt simple și suficient de rapide pentru
 * câteva mii de conturi; peste asta ar merita contoare precalculate.
 */

const nowIso = () => new Date().toISOString()
const onlineSince = () => new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()

/**
 * Perechile (utilizator, zi) în care cineva a folosit aplicația: a deschis o
 * pagină, a modificat ceva sau a cronometrat timp. Primește ziua de start de trei ori.
 */
const ACTIVE_DAYS = `
  SELECT user_id, day FROM page_activity WHERE day >= ?
  UNION
  SELECT actor_id, substr(created_at, 1, 10) FROM activity WHERE substr(created_at, 1, 10) >= ?
  UNION
  SELECT user_id, substr(ended_at, 1, 10) FROM time_entries WHERE substr(ended_at, 1, 10) >= ?
`

/** Condiția „este administrator”, inclusiv conturile din `ADMIN_EMAILS`. */
function adminCondition(alias = 'u') {
  if (!config.adminEmails.length) return { sql: `${alias}.is_admin = 1`, params: [] }

  const placeholders = config.adminEmails.map(() => '?').join(', ')
  return {
    sql: `(${alias}.is_admin = 1 OR lower(${alias}.email) IN (${placeholders}))`,
    params: [...config.adminEmails]
  }
}

const parsePayload = (text) => {
  try {
    return JSON.parse(text ?? '{}')
  } catch {
    return {}
  }
}

/** Grupează rânduri `{ day, value }` într-o hartă zi -> număr. */
const byDay = (rows, field = 'count') => new Map(rows.map((row) => [row.day, Number(row[field] ?? 0)]))

/* ---------------------------------------------------------------
   Utilizatori, cu statisticile lor
--------------------------------------------------------------- */
const USER_COLUMNS = `
  SELECT u.id, u.name, u.email, u.avatar_hue, u.role_title, u.bio, u.timezone,
         u.created_at, u.onboarded_at, u.last_seen_at, u.last_page, u.is_admin,
         (SELECT COUNT(*) FROM project_members m WHERE m.user_id = u.id) AS projects,
         (SELECT COUNT(*) FROM tasks t WHERE t.created_by = u.id) AS tasks_created,
         (SELECT COUNT(*) FROM activity a WHERE a.actor_id = u.id AND a.type = 'task.completed') AS tasks_completed,
         (SELECT COUNT(*) FROM activity a WHERE a.actor_id = u.id) AS actions,
         (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id) AS comments,
         (SELECT COALESCE(SUM(e.seconds), 0) FROM time_entries e
            WHERE e.user_id = u.id AND e.mode <> 'break') AS focus_seconds,
         (SELECT COALESCE(SUM(p.minutes), 0) FROM page_activity p WHERE p.user_id = u.id) AS minutes,
         (SELECT COUNT(*) FROM sessions s
            WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > ?) AS open_sessions,
         (SELECT a.type FROM activity a WHERE a.actor_id = u.id
            GROUP BY a.type ORDER BY COUNT(*) DESC LIMIT 1) AS top_action,
         (SELECT p.page FROM page_activity p WHERE p.user_id = u.id
            GROUP BY p.page ORDER BY SUM(p.minutes) DESC, SUM(p.visits) DESC LIMIT 1) AS top_page
  FROM users u
`

function mapUser(row, connected, since) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarHue: row.avatar_hue,
    roleTitle: row.role_title ?? '',
    createdAt: row.created_at,
    onboardedAt: row.onboarded_at ?? null,
    lastSeenAt: row.last_seen_at ?? null,
    lastPage: row.last_page || null,
    online: connected.has(row.id) || Boolean(row.last_seen_at && row.last_seen_at >= since),
    live: connected.has(row.id),
    isAdmin: Number(row.is_admin) === 1 || isConfiguredAdmin(row),
    configuredAdmin: isConfiguredAdmin(row),
    topAction: row.top_action ?? null,
    topPage: row.top_page ?? null,
    stats: {
      projects: Number(row.projects ?? 0),
      tasksCreated: Number(row.tasks_created ?? 0),
      tasksCompleted: Number(row.tasks_completed ?? 0),
      actions: Number(row.actions ?? 0),
      comments: Number(row.comments ?? 0),
      focusSeconds: Number(row.focus_seconds ?? 0),
      minutes: Number(row.minutes ?? 0),
      openSessions: Number(row.open_sessions ?? 0)
    }
  }
}

const SORTS = {
  newest: 'created_at DESC',
  oldest: 'created_at ASC',
  active: 'last_seen_at IS NULL, last_seen_at DESC',
  actions: 'actions DESC, created_at DESC',
  focus: 'focus_seconds DESC, created_at DESC',
  name: 'name COLLATE NOCASE ASC'
}

/** Lista paginată de conturi, cu căutare după nume sau email. */
export async function listUsers({ search = '', sort = 'newest', filter = 'all', limit = 50, offset = 0, connected = new Set() }) {
  const since = onlineSince()
  const term = String(search).trim().toLowerCase()
  const like = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`

  const conditions = ["(? = '' OR lower(u.name) LIKE ? ESCAPE '\\' OR lower(u.email) LIKE ? ESCAPE '\\')"]
  const params = [term, like, like]

  if (filter === 'admins') {
    const admin = adminCondition()
    conditions.push(admin.sql)
    params.push(...admin.params)
  }
  if (filter === 'new') {
    conditions.push('u.created_at >= ?')
    params.push(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
  }
  if (filter === 'inactive') {
    conditions.push('(u.last_seen_at IS NULL OR u.last_seen_at < ?)')
    params.push(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
  }

  // Online include și conexiunile WebSocket, care nu trec neapărat prin `last_seen_at`.
  if (filter === 'online') {
    const ids = [...connected]
    conditions.push(
      ids.length ? `(u.last_seen_at >= ? OR u.id IN (${ids.map(() => '?').join(', ')}))` : 'u.last_seen_at >= ?'
    )
    params.push(since, ...ids)
  }

  const where = `WHERE ${conditions.join(' AND ')}`

  const rows = await all(
    `SELECT * FROM (${USER_COLUMNS} ${where}) ORDER BY ${SORTS[sort] ?? SORTS.newest} LIMIT ? OFFSET ?`,
    [nowIso(), ...params, limit, offset]
  )

  const total = await get(`SELECT COUNT(*) AS count FROM users u ${where}`, params)

  return {
    total: Number(total?.count ?? 0),
    users: rows.map((row) => mapUser(row, connected, since))
  }
}

/* ---------------------------------------------------------------
   Prezentarea generală
--------------------------------------------------------------- */
export async function overview({ days = 30, connected = new Set() } = {}) {
  const day = normaliseToday()
  const start = shiftDay(day, -(days - 1))
  const weekStart = shiftDay(day, -6)
  const since = onlineSince()
  const admin = adminCondition()

  const totals = await get(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM users u WHERE ${admin.sql}) AS admins,
       (SELECT COUNT(*) FROM users WHERE substr(created_at, 1, 10) = ?) AS new_today,
       (SELECT COUNT(*) FROM users WHERE substr(created_at, 1, 10) >= ?) AS new_week,
       (SELECT COUNT(*) FROM users WHERE substr(created_at, 1, 10) >= ?) AS new_range,
       (SELECT COUNT(*) FROM users WHERE onboarded_at IS NOT NULL) AS onboarded,
       (SELECT COUNT(*) FROM projects WHERE archived_at IS NULL) AS projects,
       (SELECT COUNT(*) FROM projects WHERE archived_at IS NOT NULL) AS archived_projects,
       (SELECT COUNT(*) FROM tasks) AS tasks,
       (SELECT COUNT(*) FROM tasks WHERE completed = 1) AS completed_tasks,
       (SELECT COUNT(*) FROM tasks WHERE completed = 0 AND due_date IS NOT NULL AND due_date < ?) AS overdue_tasks,
       (SELECT COUNT(*) FROM comments) AS comments,
       (SELECT COUNT(*) FROM subtasks) AS subtasks,
       (SELECT COALESCE(SUM(seconds), 0) FROM time_entries WHERE mode <> 'break') AS focus_seconds,
       (SELECT COUNT(*) FROM sessions WHERE revoked_at IS NULL AND expires_at > ?) AS open_sessions`,
    [...admin.params, day, weekStart, start, day, nowIso()]
  )

  const activeSince = async (from) =>
    Number((await get(`SELECT COUNT(DISTINCT user_id) AS count FROM (${ACTIVE_DAYS})`, [from, from, from]))?.count ?? 0)

  const [activeToday, activeWeek, activeRange] = [
    await activeSince(day),
    await activeSince(weekStart),
    await activeSince(start)
  ]

  /* --- Cine e online acum --- */
  const onlineRows = await all(
    `SELECT id, name, email, avatar_hue, last_seen_at, last_page FROM users
     WHERE last_seen_at >= ? ORDER BY last_seen_at DESC`,
    [since]
  )
  const onlineIds = new Set(onlineRows.map((row) => row.id))
  const liveOnly = [...connected].filter((id) => !onlineIds.has(id))

  for (const id of liveOnly) {
    const row = await findUserById(id)
    if (row) onlineRows.push(row)
  }

  const online = onlineRows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    avatarHue: row.avatar_hue,
    lastSeenAt: row.last_seen_at ?? null,
    lastPage: row.last_page || null,
    live: connected.has(row.id)
  }))

  /* --- Serii zilnice --- */
  const signups = byDay(
    await all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM users
       WHERE substr(created_at, 1, 10) >= ? GROUP BY day`,
      [start]
    )
  )
  const active = byDay(
    await all(`SELECT day, COUNT(DISTINCT user_id) AS count FROM (${ACTIVE_DAYS}) GROUP BY day`, [start, start, start])
  )
  const created = byDay(
    await all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM activity
       WHERE type = 'task.created' AND substr(created_at, 1, 10) >= ? GROUP BY day`,
      [start]
    )
  )
  const completed = byDay(
    await all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM activity
       WHERE type = 'task.completed' AND substr(created_at, 1, 10) >= ? GROUP BY day`,
      [start]
    )
  )
  const focus = byDay(
    await all(
      `SELECT substr(ended_at, 1, 10) AS day, SUM(seconds) AS count FROM time_entries
       WHERE mode <> 'break' AND substr(ended_at, 1, 10) >= ? GROUP BY day`,
      [start]
    )
  )

  const series = Array.from({ length: days }, (unused, index) => {
    const date = shiftDay(start, index)
    return {
      date,
      signups: signups.get(date) ?? 0,
      activeUsers: active.get(date) ?? 0,
      tasksCreated: created.get(date) ?? 0,
      tasksCompleted: completed.get(date) ?? 0,
      focusSeconds: focus.get(date) ?? 0
    }
  })

  /* --- Ce se face cel mai des --- */
  const actions = (
    await all(
      `SELECT type, COUNT(*) AS count, COUNT(DISTINCT actor_id) AS users FROM activity
       WHERE substr(created_at, 1, 10) >= ? GROUP BY type`,
      [start]
    )
  ).map((row) => ({ type: row.type, count: Number(row.count), users: Number(row.users) }))

  const focusSessions = await get(
    `SELECT COUNT(*) AS count, COUNT(DISTINCT user_id) AS users FROM time_entries
     WHERE mode <> 'break' AND substr(ended_at, 1, 10) >= ?`,
    [start]
  )
  if (Number(focusSessions?.count)) {
    actions.push({ type: 'focus.session', count: Number(focusSessions.count), users: Number(focusSessions.users) })
  }
  actions.sort((a, b) => b.count - a.count)

  const pages = (
    await all(
      `SELECT page, SUM(visits) AS visits, SUM(minutes) AS minutes, COUNT(DISTINCT user_id) AS users
       FROM page_activity WHERE day >= ?
       GROUP BY page ORDER BY minutes DESC, visits DESC`,
      [start]
    )
  ).map((row) => ({
    page: row.page,
    visits: Number(row.visits ?? 0),
    minutes: Number(row.minutes ?? 0),
    users: Number(row.users ?? 0)
  }))

  /* --- Cei mai activi --- */
  const leaders = (
    await all(
      `SELECT * FROM (
         SELECT u.id, u.name, u.email, u.avatar_hue,
                (SELECT COUNT(*) FROM activity a
                   WHERE a.actor_id = u.id AND substr(a.created_at, 1, 10) >= ?) AS actions,
                (SELECT COALESCE(SUM(e.seconds), 0) FROM time_entries e
                   WHERE e.user_id = u.id AND e.mode <> 'break' AND substr(e.ended_at, 1, 10) >= ?) AS focus_seconds,
                (SELECT COALESCE(SUM(p.minutes), 0) FROM page_activity p
                   WHERE p.user_id = u.id AND p.day >= ?) AS minutes
         FROM users u
       )
       WHERE actions > 0 OR focus_seconds > 0 OR minutes > 0
       ORDER BY actions DESC, focus_seconds DESC, minutes DESC
       LIMIT 8`,
      [start, start, start]
    )
  ).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    avatarHue: row.avatar_hue,
    actions: Number(row.actions ?? 0),
    focusSeconds: Number(row.focus_seconds ?? 0),
    minutes: Number(row.minutes ?? 0)
  }))

  const recentSignups = (
    await all(
      `SELECT id, name, email, avatar_hue, created_at, onboarded_at FROM users
       ORDER BY created_at DESC LIMIT 8`
    )
  ).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    avatarHue: row.avatar_hue,
    createdAt: row.created_at,
    onboarded: Boolean(row.onboarded_at)
  }))

  return {
    day,
    days,
    generatedAt: nowIso(),
    totals: {
      users: Number(totals?.users ?? 0),
      admins: Number(totals?.admins ?? 0),
      newToday: Number(totals?.new_today ?? 0),
      newWeek: Number(totals?.new_week ?? 0),
      newRange: Number(totals?.new_range ?? 0),
      onboarded: Number(totals?.onboarded ?? 0),
      online: online.length,
      activeToday,
      activeWeek,
      activeRange,
      projects: Number(totals?.projects ?? 0),
      archivedProjects: Number(totals?.archived_projects ?? 0),
      tasks: Number(totals?.tasks ?? 0),
      completedTasks: Number(totals?.completed_tasks ?? 0),
      overdueTasks: Number(totals?.overdue_tasks ?? 0),
      comments: Number(totals?.comments ?? 0),
      subtasks: Number(totals?.subtasks ?? 0),
      focusSeconds: Number(totals?.focus_seconds ?? 0),
      openSessions: Number(totals?.open_sessions ?? 0)
    },
    online,
    series,
    actions,
    pages,
    leaders,
    recentSignups,
    feed: await activityFeed({ limit: 25 })
  }
}

/** Ultimele acțiuni din toată aplicația, opțional doar ale unui utilizator. */
export async function activityFeed({ limit = 25, userId = null } = {}) {
  const rows = await all(
    `SELECT a.id, a.type, a.payload, a.created_at, a.project_id,
            p.name AS project_name, p.color AS project_color,
            u.id AS user_id, u.name AS user_name, u.avatar_hue
     FROM activity a
     JOIN users u ON u.id = a.actor_id
     LEFT JOIN projects p ON p.id = a.project_id
     ${userId ? 'WHERE a.actor_id = ?' : ''}
     ORDER BY a.created_at DESC
     LIMIT ?`,
    userId ? [userId, limit] : [limit]
  )

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    payload: parsePayload(row.payload),
    createdAt: row.created_at,
    project: row.project_id ? { id: row.project_id, name: row.project_name, color: row.project_color } : null,
    actor: { id: row.user_id, name: row.user_name, avatarHue: row.avatar_hue }
  }))
}

/* ---------------------------------------------------------------
   Detaliile unui cont
--------------------------------------------------------------- */
export async function userDetail(userId, { connected = new Set() } = {}) {
  const since = onlineSince()
  const row = await get(`${USER_COLUMNS} WHERE u.id = ?`, [nowIso(), userId])
  if (!row) throw HttpError.notFound('Utilizatorul nu există')

  const day = normaliseToday()
  const start = shiftDay(day, -29)

  const actions = (
    await all(
      `SELECT type, COUNT(*) AS count FROM activity WHERE actor_id = ?
       GROUP BY type ORDER BY count DESC`,
      [userId]
    )
  ).map((entry) => ({ type: entry.type, count: Number(entry.count) }))

  const focusSessions = await get(
    `SELECT COUNT(*) AS count FROM time_entries WHERE user_id = ? AND mode <> 'break'`,
    [userId]
  )
  if (Number(focusSessions?.count)) {
    actions.push({ type: 'focus.session', count: Number(focusSessions.count) })
    actions.sort((a, b) => b.count - a.count)
  }

  const pages = (
    await all(
      `SELECT page, SUM(visits) AS visits, SUM(minutes) AS minutes FROM page_activity
       WHERE user_id = ? GROUP BY page ORDER BY minutes DESC, visits DESC`,
      [userId]
    )
  ).map((entry) => ({ page: entry.page, visits: Number(entry.visits ?? 0), minutes: Number(entry.minutes ?? 0) }))

  const actionsByDay = byDay(
    await all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count FROM activity
       WHERE actor_id = ? AND substr(created_at, 1, 10) >= ? GROUP BY day`,
      [userId, start]
    )
  )
  const focusByDay = byDay(
    await all(
      `SELECT substr(ended_at, 1, 10) AS day, SUM(seconds) AS count FROM time_entries
       WHERE user_id = ? AND mode <> 'break' AND substr(ended_at, 1, 10) >= ? GROUP BY day`,
      [userId, start]
    )
  )
  const minutesByDay = byDay(
    await all(
      `SELECT day, SUM(minutes) AS count FROM page_activity
       WHERE user_id = ? AND day >= ? GROUP BY day`,
      [userId, start]
    )
  )

  const series = Array.from({ length: 30 }, (unused, index) => {
    const date = shiftDay(start, index)
    return {
      date,
      actions: actionsByDay.get(date) ?? 0,
      focusSeconds: focusByDay.get(date) ?? 0,
      minutes: minutesByDay.get(date) ?? 0
    }
  })

  const projects = (
    await all(
      `SELECT p.id, p.name, p.color, p.archived_at, m.role, m.created_at AS joined_at,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS total,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.completed = 0) AS open_count,
              (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS members
       FROM project_members m
       JOIN projects p ON p.id = m.project_id
       WHERE m.user_id = ?
       ORDER BY m.created_at DESC`,
      [userId]
    )
  ).map((entry) => ({
    id: entry.id,
    name: entry.name,
    color: entry.color,
    role: entry.role,
    archived: Boolean(entry.archived_at),
    joinedAt: entry.joined_at,
    total: Number(entry.total ?? 0),
    open: Number(entry.open_count ?? 0),
    members: Number(entry.members ?? 0)
  }))

  return {
    user: {
      ...mapUser(row, connected, since),
      bio: row.bio ?? '',
      timezone: row.timezone ?? ''
    },
    actions,
    pages,
    series,
    projects,
    sessions: await listSessions(userId),
    activity: await activityFeed({ limit: 30, userId })
  }
}

/* ---------------------------------------------------------------
   Acțiuni de administrare
--------------------------------------------------------------- */
export async function setAdmin(actorId, userId, value) {
  const target = await findUserById(userId)
  if (!target) throw HttpError.notFound('Utilizatorul nu există')

  if (!value && userId === actorId) {
    throw HttpError.badRequest('Nu îți poți retrage singur drepturile de administrator')
  }

  if (!value && isConfiguredAdmin(target)) {
    throw HttpError.badRequest(
      'Contul este administrator prin variabila ADMIN_EMAILS. Scoate-l de acolo ca să îi retragi drepturile.'
    )
  }

  await run('UPDATE users SET is_admin = ? WHERE id = ?', [value ? 1 : 0, userId])
}

/** Deconectează un cont de pe toate dispozitivele. */
export async function revokeAllSessions(actorId, userId) {
  if (userId === actorId) {
    throw HttpError.badRequest('Pentru propriul cont folosește secțiunea Dispozitive din Setări')
  }

  const target = await findUserById(userId)
  if (!target) throw HttpError.notFound('Utilizatorul nu există')

  const { changes } = await run(
    'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
    [nowIso(), userId]
  )

  return changes
}
