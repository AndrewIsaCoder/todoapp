import { getDb, transaction } from '../db/index.js'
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
    commentCount: row.comment_count ?? 0
  }
}

const TASK_SELECT = `
  SELECT t.*,
         u.name AS assignee_name,
         u.avatar_hue AS assignee_hue,
         (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
  FROM tasks t
  LEFT JOIN users u ON u.id = t.assignee_id
`

/** Etichetele tuturor taskurilor dintr-un proiect, grupate pe task. */
function labelsForProject(projectId) {
  const rows = getDb()
    .prepare(
      `SELECT tl.task_id, l.id, l.name, l.color
       FROM task_labels tl
       JOIN labels l ON l.id = tl.label_id
       JOIN tasks t ON t.id = tl.task_id
       WHERE t.project_id = ?
       ORDER BY l.name`
    )
    .all(projectId)

  const grouped = new Map()
  for (const row of rows) {
    const list = grouped.get(row.task_id) ?? []
    list.push({ id: row.id, name: row.name, color: row.color })
    grouped.set(row.task_id, list)
  }
  return grouped
}

export function listTasks(projectId) {
  const rows = getDb()
    .prepare(`${TASK_SELECT} WHERE t.project_id = ? ORDER BY t.position ASC`)
    .all(projectId)

  const labels = labelsForProject(projectId)
  return rows.map((row) => mapTask(row, labels))
}

export function getTask(taskId) {
  const row = getDb().prepare(`${TASK_SELECT} WHERE t.id = ?`).get(taskId)
  if (!row) throw HttpError.notFound('Sarcina nu există')

  const labels = getDb()
    .prepare(
      `SELECT l.id, l.name, l.color FROM task_labels tl
       JOIN labels l ON l.id = tl.label_id
       WHERE tl.task_id = ? ORDER BY l.name`
    )
    .all(taskId)

  return mapTask(row, new Map([[taskId, labels]]))
}

/* ---------------------------------------------------------------
   Poziționare fracțională
--------------------------------------------------------------- */
function positionAt(projectId, afterTaskId, beforeTaskId) {
  const db = getDb()

  const readPosition = (id) => {
    if (!id) return null
    const row = db.prepare('SELECT position FROM tasks WHERE id = ? AND project_id = ?').get(id, projectId)
    if (!row) throw HttpError.badRequest('Sarcina de referință nu aparține acestui proiect')
    return row.position
  }

  const after = readPosition(afterTaskId)
  const before = readPosition(beforeTaskId)

  if (after !== null && before !== null) return (after + before) / 2
  if (after !== null) return after + STEP
  if (before !== null) return before - STEP

  const last = db.prepare('SELECT MAX(position) AS max FROM tasks WHERE project_id = ?').get(projectId)
  return (last?.max ?? 0) + STEP
}

/**
 * Când pozițiile devin prea apropiate pentru precizia numerelor cu virgulă,
 * le renumerotăm din STEP în STEP păstrând ordinea curentă.
 */
function rebalance(projectId) {
  const db = getDb()
  const rows = db
    .prepare('SELECT id FROM tasks WHERE project_id = ? ORDER BY position ASC')
    .all(projectId)

  const update = db.prepare('UPDATE tasks SET position = ? WHERE id = ?')
  rows.forEach((row, index) => update.run((index + 1) * STEP, row.id))

  return rows.length
}

function needsRebalance(projectId, position) {
  const neighbours = getDb()
    .prepare(
      `SELECT MIN(ABS(position - ?)) AS gap FROM tasks
       WHERE project_id = ? AND position <> ?`
    )
    .get(position, projectId, position)

  return neighbours?.gap !== null && neighbours?.gap !== undefined && neighbours.gap < MIN_GAP
}

/* ---------------------------------------------------------------
   Scriere
--------------------------------------------------------------- */
function syncLabels(taskId, projectId, labelIds) {
  const db = getDb()
  db.prepare('DELETE FROM task_labels WHERE task_id = ?').run(taskId)
  if (!labelIds?.length) return

  const valid = db
    .prepare(`SELECT id FROM labels WHERE project_id = ?`)
    .all(projectId)
    .map((row) => row.id)

  const insert = db.prepare('INSERT INTO task_labels (task_id, label_id) VALUES (?, ?)')
  for (const labelId of labelIds) {
    if (!valid.includes(labelId)) {
      throw HttpError.badRequest('Una dintre etichete nu aparține acestui proiect')
    }
    insert.run(taskId, labelId)
  }
}

export function createTask(projectId, userId, data) {
  return transaction((db) => {
    const timestamp = nowIso()
    const id = newId()
    const position = positionAt(projectId, data.afterTaskId ?? null, null)

    if (data.assigneeId) assertMember(projectId, data.assigneeId)

    db.prepare(
      `INSERT INTO tasks (id, project_id, title, notes, priority, due_date, assignee_id,
                          position, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      projectId,
      data.title,
      data.notes ?? '',
      data.priority ?? 'Medium',
      data.dueDate ?? null,
      data.assigneeId ?? null,
      position,
      userId,
      timestamp,
      timestamp
    )

    syncLabels(id, projectId, data.labelIds)

    logActivity({
      projectId,
      taskId: id,
      actorId: userId,
      type: 'task.created',
      payload: { title: data.title, priority: data.priority ?? 'Medium' }
    })

    return getTask(id)
  })
}

function assertMember(projectId, userId) {
  const row = getDb()
    .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
    .get(projectId, userId)

  if (!row) throw HttpError.badRequest('Responsabilul trebuie să fie membru al proiectului')
}

const FIELD_COLUMNS = {
  title: 'title',
  notes: 'notes',
  priority: 'priority',
  dueDate: 'due_date',
  assigneeId: 'assignee_id'
}

export function updateTask(taskId, userId, changes) {
  return transaction((db) => {
    const current = getTask(taskId)
    const fields = []
    const values = []
    const changed = {}

    for (const [key, column] of Object.entries(FIELD_COLUMNS)) {
      if (changes[key] === undefined) continue
      if (key === 'assigneeId' && changes[key]) assertMember(current.projectId, changes[key])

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
      db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`).run(...values)
    }

    if (changes.labelIds !== undefined) {
      syncLabels(taskId, current.projectId, changes.labelIds)
      changed.labelIds = changes.labelIds
    }

    logActivity({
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
  return transaction((db) => {
    const task = getTask(taskId)
    let position = positionAt(task.projectId, afterTaskId, beforeTaskId)

    db.prepare('UPDATE tasks SET position = ?, updated_at = ? WHERE id = ?').run(
      position,
      nowIso(),
      taskId
    )

    if (needsRebalance(task.projectId, position)) {
      rebalance(task.projectId)
    }

    logActivity({
      projectId: task.projectId,
      taskId,
      actorId: userId,
      type: 'task.moved',
      payload: { title: task.title }
    })

    return listTasks(task.projectId)
  })
}

export function deleteTask(taskId, userId) {
  const task = getTask(taskId)
  getDb().prepare('DELETE FROM tasks WHERE id = ?').run(taskId)

  logActivity({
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
  return getDb()
    .prepare('SELECT id, name, color FROM labels WHERE project_id = ? ORDER BY name')
    .all(projectId)
}

export function createLabel(projectId, { name, color }) {
  const existing = getDb()
    .prepare('SELECT 1 FROM labels WHERE project_id = ? AND name = ?')
    .get(projectId, name)

  if (existing) throw HttpError.conflict('Există deja o etichetă cu acest nume')

  const label = { id: newId(), name, color }
  getDb()
    .prepare('INSERT INTO labels (id, project_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(label.id, projectId, name, color, nowIso())

  return label
}

export function deleteLabel(projectId, labelId) {
  const result = getDb()
    .prepare('DELETE FROM labels WHERE id = ? AND project_id = ?')
    .run(labelId, projectId)

  if (result.changes === 0) throw HttpError.notFound('Eticheta nu există')
}

/* ---------------------------------------------------------------
   Comentarii
--------------------------------------------------------------- */
export function listComments(taskId) {
  return getDb()
    .prepare(
      `SELECT c.id, c.body, c.created_at, u.id AS user_id, u.name, u.avatar_hue
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.task_id = ? ORDER BY c.created_at ASC`
    )
    .all(taskId)
    .map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      author: { id: row.user_id, name: row.name, avatarHue: row.avatar_hue }
    }))
}

export function createComment(taskId, userId, body) {
  const task = getTask(taskId)
  const comment = { id: newId(), created_at: nowIso() }

  getDb()
    .prepare('INSERT INTO comments (id, task_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(comment.id, taskId, userId, body, comment.created_at)

  logActivity({
    projectId: task.projectId,
    taskId,
    actorId: userId,
    type: 'comment.added',
    payload: { title: task.title }
  })

  return listComments(taskId)
}
