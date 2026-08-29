import { getDb } from '../db/index.js'
import { newId } from '../lib/crypto.js'

/**
 * Înregistrează o acțiune în jurnalul proiectului.
 * Tipurile sunt stabile, pentru că interfața le traduce în text.
 */
export function logActivity({ projectId, taskId = null, actorId, type, payload = {} }) {
  const entry = {
    id: newId(),
    project_id: projectId,
    task_id: taskId,
    actor_id: actorId,
    type,
    payload: JSON.stringify(payload),
    created_at: new Date().toISOString()
  }

  getDb()
    .prepare(
      `INSERT INTO activity (id, project_id, task_id, actor_id, type, payload, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.id,
      entry.project_id,
      entry.task_id,
      entry.actor_id,
      entry.type,
      entry.payload,
      entry.created_at
    )

  return entry
}

/** Ultimele intrări din jurnal, cu datele autorului. */
export function listActivity(projectId, limit = 50) {
  return getDb()
    .prepare(
      `SELECT a.*, u.name AS actor_name, u.avatar_hue AS actor_hue
       FROM activity a
       JOIN users u ON u.id = a.actor_id
       WHERE a.project_id = ?
       ORDER BY a.created_at DESC
       LIMIT ?`
    )
    .all(projectId, limit)
    .map((row) => ({
      id: row.id,
      projectId: row.project_id,
      taskId: row.task_id,
      type: row.type,
      payload: JSON.parse(row.payload),
      createdAt: row.created_at,
      actor: { id: row.actor_id, name: row.actor_name, avatarHue: row.actor_hue }
    }))
}
