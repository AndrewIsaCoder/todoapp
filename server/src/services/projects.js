import { getDb, transaction } from '../db/index.js'
import { newId } from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'
import { findUserByEmail } from './users.js'
import { logActivity } from './activity.js'

const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 }

const nowIso = () => new Date().toISOString()

export const roleAtLeast = (role, minimum) => (ROLE_RANK[role] ?? 0) >= ROLE_RANK[minimum]

function mapProject(row) {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    ownerId: row.owner_id,
    position: row.position,
    archived: Boolean(row.archived_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    role: row.role,
    taskCount: row.task_count ?? 0,
    openTaskCount: row.open_task_count ?? 0,
    memberCount: row.member_count ?? 1
  }
}

/** Proiectele în care utilizatorul este membru, cu rolul și statisticile lui. */
export function listProjects(userId) {
  return getDb()
    .prepare(
      `SELECT p.*, m.role,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.completed = 0) AS open_task_count,
              (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count
       FROM projects p
       JOIN project_members m ON m.project_id = p.id
       WHERE m.user_id = ?
       ORDER BY p.position ASC, p.created_at ASC`
    )
    .all(userId)
    .map(mapProject)
}

/**
 * Verifică apartenența la proiect și rolul minim necesar.
 * Întoarce proiectul împreună cu rolul utilizatorului.
 */
export function requireMembership(projectId, userId, minimumRole = 'viewer') {
  const row = getDb()
    .prepare(
      `SELECT p.*, m.role FROM projects p
       JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
       WHERE p.id = ?`
    )
    .get(userId, projectId)

  if (!row) throw HttpError.notFound('Proiectul nu există sau nu ai acces la el')

  if (!roleAtLeast(row.role, minimumRole)) {
    throw HttpError.forbidden(
      minimumRole === 'owner'
        ? 'Doar proprietarul proiectului poate face această operație'
        : 'Ai doar drept de vizualizare în acest proiect'
    )
  }

  return mapProject(row)
}

export function createProject(userId, { name, color }) {
  return transaction((db) => {
    const timestamp = nowIso()
    const last = db
      .prepare(
        `SELECT MAX(p.position) AS max_position FROM projects p
         JOIN project_members m ON m.project_id = p.id
         WHERE m.user_id = ?`
      )
      .get(userId)

    const project = {
      id: newId(),
      name,
      color,
      owner_id: userId,
      position: (last?.max_position ?? 0) + 1000,
      created_at: timestamp,
      updated_at: timestamp,
      role: 'owner'
    }

    db.prepare(
      `INSERT INTO projects (id, name, color, owner_id, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(project.id, project.name, project.color, userId, project.position, timestamp, timestamp)

    db.prepare(
      `INSERT INTO project_members (project_id, user_id, role, created_at) VALUES (?, ?, ?, ?)`
    ).run(project.id, userId, 'owner', timestamp)

    logActivity({
      projectId: project.id,
      actorId: userId,
      type: 'project.created',
      payload: { name }
    })

    return mapProject(project)
  })
}

export function updateProject(projectId, userId, changes) {
  const db = getDb()
  const fields = []
  const values = []

  if (changes.name !== undefined) {
    fields.push('name = ?')
    values.push(changes.name)
  }
  if (changes.color !== undefined) {
    fields.push('color = ?')
    values.push(changes.color)
  }
  if (changes.archived !== undefined) {
    fields.push('archived_at = ?')
    values.push(changes.archived ? nowIso() : null)
  }

  fields.push('updated_at = ?')
  values.push(nowIso(), projectId)

  db.prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`).run(...values)

  logActivity({ projectId, actorId: userId, type: 'project.updated', payload: changes })

  return requireMembership(projectId, userId)
}

export function deleteProject(projectId) {
  getDb().prepare('DELETE FROM projects WHERE id = ?').run(projectId)
}

/* ---------------------------------------------------------------
   Membri
--------------------------------------------------------------- */
export function listMembers(projectId) {
  return getDb()
    .prepare(
      `SELECT m.role, m.created_at, u.id, u.email, u.name, u.avatar_hue
       FROM project_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.project_id = ?
       ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, u.name`
    )
    .all(projectId)
    .map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      avatarHue: row.avatar_hue,
      role: row.role,
      joinedAt: row.created_at
    }))
}

export function addMember(projectId, actorId, { email, role }) {
  const user = findUserByEmail(email)
  if (!user) {
    throw HttpError.notFound('Nu există niciun cont cu această adresă de email')
  }

  const existing = getDb()
    .prepare('SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?')
    .get(projectId, user.id)

  if (existing) throw HttpError.conflict('Utilizatorul este deja membru al proiectului')

  getDb()
    .prepare(
      'INSERT INTO project_members (project_id, user_id, role, created_at) VALUES (?, ?, ?, ?)'
    )
    .run(projectId, user.id, role, nowIso())

  logActivity({
    projectId,
    actorId,
    type: 'member.added',
    payload: { userId: user.id, name: user.name, role }
  })

  return listMembers(projectId)
}

export function updateMemberRole(projectId, actorId, memberId, role) {
  const db = getDb()
  const project = db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(projectId)

  if (project.owner_id === memberId && role !== 'owner') {
    throw HttpError.badRequest('Proprietarul proiectului nu își poate schimba rolul')
  }

  const result = db
    .prepare('UPDATE project_members SET role = ? WHERE project_id = ? AND user_id = ?')
    .run(role, projectId, memberId)

  if (result.changes === 0) throw HttpError.notFound('Membrul nu face parte din proiect')

  logActivity({
    projectId,
    actorId,
    type: 'member.role_changed',
    payload: { userId: memberId, role }
  })

  return listMembers(projectId)
}

export function removeMember(projectId, actorId, memberId) {
  const db = getDb()
  const project = db.prepare('SELECT owner_id FROM projects WHERE id = ?').get(projectId)

  if (project.owner_id === memberId) {
    throw HttpError.badRequest('Proprietarul nu poate fi eliminat din proiect')
  }

  const result = db
    .prepare('DELETE FROM project_members WHERE project_id = ? AND user_id = ?')
    .run(projectId, memberId)

  if (result.changes === 0) throw HttpError.notFound('Membrul nu face parte din proiect')

  logActivity({ projectId, actorId, type: 'member.removed', payload: { userId: memberId } })

  return listMembers(projectId)
}
