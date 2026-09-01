import { all, get, run, transaction } from '../db/index.js'
import { newId } from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'
import { logActivity } from './activity.js'

const nowIso = () => new Date().toISOString()

/** Distanța minimă acceptată între două poziții înainte de reechilibrare. */
const MIN_GAP = 0.000001
const STEP = 1000

/* ---------------------------------------------------------------
   Citire
--------------------------------------------------------------- */
function mapTask(row, labelsByTask) {
  return {
    id: row.id,
    projectId: row.project_id,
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
    labels: labelsByTask?.get(row.id) ?? [],
    commentCount: row.comment_count ?? 0,
    estimateMinutes: row.estimate_minutes ?? null,
    trackedSeconds: row.tracked_seconds ?? 0,
    /** Momentul pornirii cronometrului, sau `null` dacă nu rulează. */
    timerStartedAt: row.timer_started_at ?? null,
    timerUserId: row.timer_user_id ?? null,
    subtaskCount: row.subtask_count ?? 0,
    subtaskDone: row.subtask_done ?? 0
  }
}

const TASK_SELECT = `
  SELECT t.*,
         u.name AS assignee_name,
         u.avatar_hue AS assignee_hue,
         (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
         (SELECT COUNT(*) FROM subtasks s WHERE s.task_id = t.id AND s.done = 1) AS subtask_done
  FROM tasks t
  LEFT JOIN users u ON u.id = t.assignee_id
`

/** Etichetele tuturor taskurilor dintr-un proiect, grupate pe task. */
async function labelsForProject(projectId) {
  const rows = await all(
    `SELECT tl.task_id, l.id, l.name, l.color
     FROM task_labels tl
     JOIN labels l ON l.id = tl.label_id
     JOIN tasks t ON t.id = tl.task_id
     WHERE t.project_id = ?
     ORDER BY l.name`,
    [projectId]
  )

  const grouped = new Map()
  for (const row of rows) {
    const list = grouped.get(row.task_id) ?? []
    list.push({ id: row.id, name: row.name, color: row.color })
    grouped.set(row.task_id, list)
  }
  return grouped
}

export async function listTasks(projectId) {
  const rows = await all(`${TASK_SELECT} WHERE t.project_id = ? ORDER BY t.position ASC`, [
    projectId
  ])

  const labels = await labelsForProject(projectId)
  return rows.map((row) => mapTask(row, labels))
}

export async function getTask(taskId) {
  const row = await get(`${TASK_SELECT} WHERE t.id = ?`, [taskId])
  if (!row) throw HttpError.notFound('Sarcina nu există')

  const labels = await all(
    `SELECT l.id, l.name, l.color FROM task_labels tl
     JOIN labels l ON l.id = tl.label_id
     WHERE tl.task_id = ? ORDER BY l.name`,
    [taskId]
  )

  const task = mapTask(row, new Map([[taskId, labels]]))
  task.subtasks = await listSubtasks(taskId)
  return task
}

/* ---------------------------------------------------------------
   Poziționare fracțională
--------------------------------------------------------------- */
async function positionAt(projectId, afterTaskId, beforeTaskId) {
  const readPosition = async (id) => {
    if (!id) return null
    const row = await get('SELECT position FROM tasks WHERE id = ? AND project_id = ?', [
      id,
      projectId
    ])
    if (!row) throw HttpError.badRequest('Sarcina de referință nu aparține acestui proiect')
    return row.position
  }

  const after = await readPosition(afterTaskId)
  const before = await readPosition(beforeTaskId)

  if (after !== null && before !== null) return (after + before) / 2
  if (after !== null) return after + STEP
  if (before !== null) return before - STEP

  const last = await get('SELECT MAX(position) AS max FROM tasks WHERE project_id = ?', [projectId])
  return (last?.max ?? 0) + STEP
}

/**
 * Când pozițiile devin prea apropiate pentru precizia numerelor cu virgulă,
 * le renumerotăm din STEP în STEP păstrând ordinea curentă.
 */
async function rebalance(projectId) {
  const rows = await all('SELECT id FROM tasks WHERE project_id = ? ORDER BY position ASC', [
    projectId
  ])

  for (const [index, row] of rows.entries()) {
    await run('UPDATE tasks SET position = ? WHERE id = ?', [(index + 1) * STEP, row.id])
  }

  return rows.length
}

async function needsRebalance(projectId, position) {
  const neighbours = await get(
    `SELECT MIN(ABS(position - ?)) AS gap FROM tasks
     WHERE project_id = ? AND position <> ?`,
    [position, projectId, position]
  )

  return neighbours?.gap !== null && neighbours?.gap !== undefined && neighbours.gap < MIN_GAP
}

/* ---------------------------------------------------------------
   Scriere
--------------------------------------------------------------- */
async function syncLabels(taskId, projectId, labelIds) {
  await run('DELETE FROM task_labels WHERE task_id = ?', [taskId])
  if (!labelIds?.length) return

  const rows = await all('SELECT id FROM labels WHERE project_id = ?', [projectId])
  const valid = rows.map((row) => row.id)

  for (const labelId of labelIds) {
    if (!valid.includes(labelId)) {
      throw HttpError.badRequest('Una dintre etichete nu aparține acestui proiect')
    }
    await run('INSERT INTO task_labels (task_id, label_id) VALUES (?, ?)', [taskId, labelId])
  }
}

export function createTask(projectId, userId, data) {
  return transaction(async () => {
    const timestamp = nowIso()
    const id = newId()
    const position = await positionAt(projectId, data.afterTaskId ?? null, null)

    if (data.assigneeId) await assertMember(projectId, data.assigneeId)

    await run(
      `INSERT INTO tasks (id, project_id, title, notes, priority, due_date, assignee_id,
                          position, created_by, estimate_minutes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        projectId,
        data.title,
        data.notes ?? '',
        data.priority ?? 'Medium',
        data.dueDate ?? null,
        data.assigneeId ?? null,
        position,
        userId,
        data.estimateMinutes ?? null,
        timestamp,
        timestamp
      ]
    )

    await syncLabels(id, projectId, data.labelIds)

    await logActivity({
      projectId,
      taskId: id,
      actorId: userId,
      type: 'task.created',
      payload: { title: data.title, priority: data.priority ?? 'Medium' }
    })

    return getTask(id)
  })
}

async function assertMember(projectId, userId) {
  const row = await get(
    'SELECT 1 AS ok FROM project_members WHERE project_id = ? AND user_id = ?',
    [projectId, userId]
  )

  if (!row) throw HttpError.badRequest('Responsabilul trebuie să fie membru al proiectului')
}

const FIELD_COLUMNS = {
  title: 'title',
  notes: 'notes',
  priority: 'priority',
  dueDate: 'due_date',
  assigneeId: 'assignee_id',
  estimateMinutes: 'estimate_minutes'
}

export function updateTask(taskId, userId, changes) {
  return transaction(async () => {
    const current = await getTask(taskId)
    const fields = []
    const values = []
    const changed = {}

    for (const [key, column] of Object.entries(FIELD_COLUMNS)) {
      if (changes[key] === undefined) continue
      if (key === 'assigneeId' && changes[key]) await assertMember(current.projectId, changes[key])

      fields.push(`${column} = ?`)
      values.push(changes[key])
      changed[key] = changes[key]
    }

    if (changes.completed !== undefined) {
      fields.push('completed = ?', 'completed_at = ?')
      values.push(changes.completed ? 1 : 0, changes.completed ? nowIso() : null)
      changed.completed = changes.completed
    }

    if (fields.length > 0) {
      fields.push('updated_at = ?')
      values.push(nowIso(), taskId)
      await run(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`, values)
    }

    if (changes.labelIds !== undefined) {
      await syncLabels(taskId, current.projectId, changes.labelIds)
      changed.labelIds = changes.labelIds
    }

    await logActivity({
      projectId: current.projectId,
      taskId,
      actorId: userId,
      type: changes.completed === undefined ? 'task.updated' : changes.completed ? 'task.completed' : 'task.reopened',
      payload: { title: current.title, changed }
    })

    return getTask(taskId)
  })
}

export function moveTask(taskId, userId, { afterTaskId, beforeTaskId }) {
  return transaction(async () => {
    const task = await getTask(taskId)
    const position = await positionAt(task.projectId, afterTaskId, beforeTaskId)

    await run('UPDATE tasks SET position = ?, updated_at = ? WHERE id = ?', [
      position,
      nowIso(),
      taskId
    ])

    if (await needsRebalance(task.projectId, position)) {
      await rebalance(task.projectId)
    }

    await logActivity({
      projectId: task.projectId,
      taskId,
      actorId: userId,
      type: 'task.moved',
      payload: { title: task.title }
    })

    return listTasks(task.projectId)
  })
}

export async function deleteTask(taskId, userId) {
  const task = await getTask(taskId)
  await run('DELETE FROM tasks WHERE id = ?', [taskId])

  await logActivity({
    projectId: task.projectId,
    actorId: userId,
    type: 'task.deleted',
    payload: { title: task.title }
  })

  return task
}

/* ---------------------------------------------------------------
   Etichete
--------------------------------------------------------------- */
export function listLabels(projectId) {
  return all('SELECT id, name, color FROM labels WHERE project_id = ? ORDER BY name', [projectId])
}

export async function createLabel(projectId, { name, color }) {
  const existing = await get('SELECT 1 AS ok FROM labels WHERE project_id = ? AND name = ?', [
    projectId,
    name
  ])

  if (existing) throw HttpError.conflict('Există deja o etichetă cu acest nume')

  const label = { id: newId(), name, color }
  await run('INSERT INTO labels (id, project_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)', [
    label.id,
    projectId,
    name,
    color,
    nowIso()
  ])

  return label
}

export async function deleteLabel(projectId, labelId) {
  const result = await run('DELETE FROM labels WHERE id = ? AND project_id = ?', [
    labelId,
    projectId
  ])

  if (result.changes === 0) throw HttpError.notFound('Eticheta nu există')
}

/* ---------------------------------------------------------------
   Comentarii
--------------------------------------------------------------- */
export async function listComments(taskId) {
  const rows = await all(
    `SELECT c.id, c.body, c.created_at, u.id AS user_id, u.name, u.avatar_hue
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.task_id = ? ORDER BY c.created_at ASC`,
    [taskId]
  )

  return rows.map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
    author: { id: row.user_id, name: row.name, avatarHue: row.avatar_hue }
  }))
}

export async function createComment(taskId, userId, body) {
  const task = await getTask(taskId)
  const comment = { id: newId(), created_at: nowIso() }

  await run('INSERT INTO comments (id, task_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)', [
    comment.id,
    taskId,
    userId,
    body,
    comment.created_at
  ])

  await logActivity({
    projectId: task.projectId,
    taskId,
    actorId: userId,
    type: 'comment.added',
    payload: { title: task.title }
  })

  return listComments(taskId)
}

/* ---------------------------------------------------------------
   Pașii unei sarcini
--------------------------------------------------------------- */
const mapSubtask = (row) => ({
  id: row.id,
  taskId: row.task_id,
  title: row.title,
  done: Boolean(row.done),
  position: row.position,
  createdAt: row.created_at
})

export async function listSubtasks(taskId) {
  const rows = await all('SELECT * FROM subtasks WHERE task_id = ? ORDER BY position ASC', [taskId])
  return rows.map(mapSubtask)
}

export async function createSubtask(taskId, { title }) {
  const last = await get('SELECT MAX(position) AS max FROM subtasks WHERE task_id = ?', [taskId])

  await run(
    'INSERT INTO subtasks (id, task_id, title, position, created_at) VALUES (?, ?, ?, ?, ?)',
    [newId(), taskId, title, (last?.max ?? 0) + STEP, nowIso()]
  )

  return listSubtasks(taskId)
}

/** Întoarce sarcina părinte a unui pas — rutele au nevoie de ea pentru drepturi. */
export async function getSubtaskParent(subtaskId) {
  const row = await get('SELECT task_id FROM subtasks WHERE id = ?', [subtaskId])
  if (!row) throw HttpError.notFound('Pasul nu există')
  return getTask(row.task_id)
}

export async function updateSubtask(subtaskId, changes) {
  const fields = []
  const values = []

  if (changes.title !== undefined) {
    fields.push('title = ?')
    values.push(changes.title)
  }
  if (changes.done !== undefined) {
    fields.push('done = ?')
    values.push(changes.done ? 1 : 0)
  }

  values.push(subtaskId)
  await run(`UPDATE subtasks SET ${fields.join(', ')} WHERE id = ?`, values)

  const row = await get('SELECT task_id FROM subtasks WHERE id = ?', [subtaskId])
  return listSubtasks(row.task_id)
}

export async function deleteSubtask(subtaskId) {
  const row = await get('SELECT task_id FROM subtasks WHERE id = ?', [subtaskId])
  if (!row) throw HttpError.notFound('Pasul nu există')

  await run('DELETE FROM subtasks WHERE id = ?', [subtaskId])
  return listSubtasks(row.task_id)
}

/* ---------------------------------------------------------------
   Timp lucrat

   `tasks.tracked_seconds` este totalul, iar `time_entries` păstrează fiecare
   sesiune în parte — de acolo vin statisticile din pagina de focus.
--------------------------------------------------------------- */

/** Adaugă o sesiune la totalul sarcinii și o scrie în jurnal. */
async function addTime(task, userId, { seconds, mode, note = '', startedAt }) {
  const endedAt = nowIso()

  await run('INSERT INTO time_entries (id, user_id, task_id, project_id, mode, seconds, note, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    newId(),
    userId,
    task?.id ?? null,
    task?.projectId ?? null,
    mode,
    seconds,
    note,
    startedAt ?? new Date(Date.now() - seconds * 1000).toISOString(),
    endedAt
  ])

  if (task) {
    await run('UPDATE tasks SET tracked_seconds = tracked_seconds + ?, updated_at = ? WHERE id = ?', [
      seconds,
      endedAt,
      task.id
    ])
  }
}

/** Pornește cronometrul pe o sarcină. Un cronometru deja pornit rămâne neschimbat. */
export async function startTimer(taskId, userId) {
  const task = await getTask(taskId)

  if (task.timerStartedAt) {
    if (task.timerUserId !== userId) {
      throw HttpError.conflict('Cronometrul rulează deja pentru altcineva din echipă')
    }
    return task
  }

  await run('UPDATE tasks SET timer_started_at = ?, timer_user_id = ?, updated_at = ? WHERE id = ?', [
    nowIso(),
    userId,
    nowIso(),
    taskId
  ])

  return getTask(taskId)
}

/** Oprește cronometrul și adaugă timpul scurs la totalul sarcinii. */
export async function stopTimer(taskId, userId) {
  const task = await getTask(taskId)
  if (!task.timerStartedAt) return task

  const startedAt = task.timerStartedAt
  const seconds = Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 1000))

  await run('UPDATE tasks SET timer_started_at = NULL, timer_user_id = NULL WHERE id = ?', [taskId])

  // Sub un minut nu are rost să apară în jurnal — a fost o pornire din greșeală.
  if (seconds >= 60) {
    await addTime(task, task.timerUserId ?? userId, { seconds, mode: 'focus', startedAt })
  }

  return getTask(taskId)
}

/** Timp adăugat manual, în minute. */
export async function logTime(taskId, userId, { minutes, note }) {
  const task = await getTask(taskId)
  await addTime(task, userId, { seconds: minutes * 60, mode: 'manual', note })

  return getTask(taskId)
}

/** Sesiune de focus încheiată în pagina de pomodoro (poate fi fără sarcină). */
export async function logFocusSession(userId, { taskId, mode, seconds, note, startedAt }) {
  const task = taskId ? await getTask(taskId) : null
  await addTime(task, userId, { seconds, mode, note, startedAt })

  return task ? getTask(taskId) : null
}
