import { all, get } from '../db/index.js'

/**
 * Rapoartele care traversează toate proiectele utilizatorului.
 *
 * Aici stau interogările pentru panoul de start, agenda zilei, calendar și
 * pagina de statistici — tot ce nu aparține unui singur proiect.
 */

const DAY = 24 * 60 * 60 * 1000

/** Ziua curentă în format AAAA-LL-ZZ. Clientul o trimite în fusul lui orar. */
export function normaliseToday(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value : new Date().toISOString().slice(0, 10)
}

/** Data de peste `offset` zile față de `isoDay`. */
export function shiftDay(isoDay, offset) {
  const [year, month, day] = isoDay.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day) + offset * DAY)
  return date.toISOString().slice(0, 10)
}

/* ---------------------------------------------------------------
   Sarcinile din toate proiectele
--------------------------------------------------------------- */
const MY_TASKS = `
  SELECT t.*,
         p.name AS project_name,
         p.color AS project_color,
         u.name AS assignee_name,
         u.avatar_hue AS assignee_hue,
         (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.done = 1) AS subtask_done
  FROM tasks t
  JOIN projects p ON p.id = t.project_id
  JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
  LEFT JOIN users u ON u.id = t.assignee_id
  WHERE p.archived_at IS NULL
`

function mapRow(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    projectColor: row.project_color,
    title: row.title,
    notes: row.notes,
    priority: row.priority,
    completed: Boolean(row.completed),
    dueDate: row.due_date,
    position: row.position,
    createdBy: row.created_by,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    assignee: row.assignee_id
      ? { id: row.assignee_id, name: row.assignee_name, avatarHue: row.assignee_hue }
      : null,
    labels: [],
    commentCount: row.comment_count ?? 0,
    estimateMinutes: row.estimate_minutes ?? null,
    trackedSeconds: row.tracked_seconds ?? 0,
    timerStartedAt: row.timer_started_at ?? null,
    timerUserId: row.timer_user_id ?? null,
    subtaskCount: row.subtask_count ?? 0,
    subtaskDone: row.subtask_done ?? 0
  }
}

/**
 * Agenda personală, împărțită pe intervale.
 * O sarcină apare într-un singur grup: întârziate, azi, mâine, săptămâna asta, mai târziu.
 */
export async function agenda(userId, today) {
  const day = normaliseToday(today)
  const tomorrow = shiftDay(day, 1)
  const weekEnd = shiftDay(day, 7)

  const open = (
    await all(`${MY_TASKS} AND t.completed = 0 ORDER BY t.due_date ASC, t.position ASC`, [userId])
  ).map(mapRow)

  const done = (
    await all(
      `${MY_TASKS} AND t.completed = 1 AND substr(t.completed_at, 1, 10) = ?
       ORDER BY t.completed_at DESC`,
      [userId, day]
    )
  ).map(mapRow)

  const mine = (task) => !task.assignee || task.assignee.id === userId

  return {
    day,
    overdue: open.filter((task) => task.dueDate && task.dueDate < day),
    today: open.filter((task) => task.dueDate === day),
    tomorrow: open.filter((task) => task.dueDate === tomorrow),
    week: open.filter((task) => task.dueDate && task.dueDate > tomorrow && task.dueDate <= weekEnd),
    later: open.filter((task) => task.dueDate && task.dueDate > weekEnd),
    unscheduled: open.filter((task) => !task.dueDate && mine(task)),
    completedToday: done
  }
}

/** Toate sarcinile cu termen dintr-un interval — sursa pentru calendar. */
export async function calendar(userId, from, to) {
  const rows = await all(
    `${MY_TASKS} AND t.due_date IS NOT NULL AND t.due_date >= ? AND t.due_date <= ?
     ORDER BY t.due_date ASC, t.position ASC`,
    [userId, from, to]
  )

  return rows.map(mapRow)
}

/* ---------------------------------------------------------------
   Serii zilnice pentru grafice
--------------------------------------------------------------- */

/**
 * Sarcini finalizate și secunde de lucru, zi cu zi.
 *
 * Finalizările vin din jurnalul de activitate, pentru că acolo se știe cine a
 * bifat sarcina; `tasks.completed_at` ar număra și munca altcuiva.
 */
export async function dailySeries(userId, today, days) {
  const day = normaliseToday(today)
  const start = shiftDay(day, -(days - 1))

  const completions = await all(
    `SELECT substr(created_at, 1, 10) AS day, COUNT(DISTINCT task_id) AS count
     FROM activity
     WHERE actor_id = ? AND type = 'task.completed' AND substr(created_at, 1, 10) >= ?
     GROUP BY day`,
    [userId, start]
  )

  const focus = await all(
    `SELECT substr(ended_at, 1, 10) AS day, SUM(seconds) AS seconds, COUNT(*) AS sessions
     FROM time_entries
     WHERE user_id = ? AND mode <> 'break' AND substr(ended_at, 1, 10) >= ?
     GROUP BY day`,
    [userId, start]
  )

  const doneByDay = new Map(completions.map((row) => [row.day, Number(row.count)]))
  const focusByDay = new Map(focus.map((row) => [row.day, Number(row.seconds)]))
  const sessionsByDay = new Map(focus.map((row) => [row.day, Number(row.sessions)]))

  return Array.from({ length: days }, (unused, index) => {
    const date = shiftDay(start, index)
    return {
      date,
      completed: doneByDay.get(date) ?? 0,
      focusSeconds: focusByDay.get(date) ?? 0,
      sessions: sessionsByDay.get(date) ?? 0
    }
  })
}

/** Zile consecutive, până azi, în care s-a finalizat cel puțin o sarcină. */
export function streakFrom(series) {
  let streak = 0

  for (let index = series.length - 1; index >= 0; index -= 1) {
    if (series[index].completed > 0) {
      streak += 1
      continue
    }
    // Ziua de azi poate fi încă goală fără să rupă seria.
    if (index !== series.length - 1) break
  }

  return streak
}

/* ---------------------------------------------------------------
   Panoul de start
--------------------------------------------------------------- */
export async function overview(userId, today) {
  const day = normaliseToday(today)
  const [plan, series] = await Promise.all([agenda(userId, day), dailySeries(userId, day, 14)])

  const counts = await get(
    `SELECT
       (SELECT COUNT(*) FROM tasks t
          JOIN projects p ON p.id = t.project_id
          JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
          WHERE p.archived_at IS NULL AND t.completed = 0) AS open_count,
       (SELECT COUNT(*) FROM tasks t
          JOIN projects p ON p.id = t.project_id
          JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
          WHERE p.archived_at IS NULL AND t.completed = 0 AND t.assignee_id = ?) AS assigned_count,
       (SELECT COUNT(*) FROM projects p
          JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
          WHERE p.archived_at IS NULL) AS project_count`,
    [userId, userId, userId, userId]
  )

  const priorities = await all(
    `SELECT t.priority, COUNT(*) AS count FROM tasks t
     JOIN projects p ON p.id = t.project_id
     JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
     WHERE p.archived_at IS NULL AND t.completed = 0
     GROUP BY t.priority`,
    [userId]
  )

  const projects = (
    await all(
      `SELECT p.id, p.name, p.color,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS total,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.completed = 0) AS open_count,
              (SELECT SUM(e.seconds) FROM time_entries e WHERE e.project_id = p.id AND e.user_id = ?) AS seconds
       FROM projects p
       JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
       WHERE p.archived_at IS NULL
       ORDER BY p.position ASC`,
      [userId, userId]
    )
  ).map((row) => ({
    id: row.id,
    name: row.name,
    color: row.color,
    total: Number(row.total ?? 0),
    open: Number(row.open_count ?? 0),
    focusSeconds: Number(row.seconds ?? 0)
  }))

  const todayEntry = series[series.length - 1] ?? { completed: 0, focusSeconds: 0, sessions: 0 }
  const weekSeconds = series.slice(-7).reduce((sum, entry) => sum + entry.focusSeconds, 0)

  return {
    day,
    counts: {
      open: Number(counts?.open_count ?? 0),
      assigned: Number(counts?.assigned_count ?? 0),
      projects: Number(counts?.project_count ?? 0),
      dueToday: plan.today.length,
      overdue: plan.overdue.length,
      completedToday: todayEntry.completed
    },
    priorities: {
      High: Number(priorities.find((row) => row.priority === 'High')?.count ?? 0),
      Medium: Number(priorities.find((row) => row.priority === 'Medium')?.count ?? 0),
      Low: Number(priorities.find((row) => row.priority === 'Low')?.count ?? 0)
    },
    focus: {
      todaySeconds: todayEntry.focusSeconds,
      weekSeconds,
      sessionsToday: todayEntry.sessions
    },
    streak: streakFrom(series),
    series,
    projects,
    agenda: {
      overdue: plan.overdue.slice(0, 8),
      today: plan.today.slice(0, 8),
      tomorrow: plan.tomorrow.slice(0, 5),
      unscheduled: plan.unscheduled.slice(0, 5),
      completedToday: plan.completedToday.slice(0, 8)
    }
  }
}

/* ---------------------------------------------------------------
   Jurnalul sesiunilor de lucru
--------------------------------------------------------------- */
export async function timeEntries(userId, limit = 30) {
  const rows = await all(
    `SELECT e.*, t.title AS task_title, p.name AS project_name, p.color AS project_color
     FROM time_entries e
     LEFT JOIN tasks t ON t.id = e.task_id
     LEFT JOIN projects p ON p.id = e.project_id
     WHERE e.user_id = ?
     ORDER BY e.ended_at DESC
     LIMIT ?`,
    [userId, limit]
  )

  return rows.map((row) => ({
    id: row.id,
    taskId: row.task_id,
    taskTitle: row.task_title ?? null,
    projectId: row.project_id,
    projectName: row.project_name ?? null,
    projectColor: row.project_color ?? null,
    mode: row.mode,
    seconds: Number(row.seconds ?? 0),
    note: row.note ?? '',
    startedAt: row.started_at,
    endedAt: row.ended_at
  }))
}
