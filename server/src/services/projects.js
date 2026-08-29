import { all, get, run, transaction } from '../db/index.js'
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
export async function listProjects(userId) {
  const rows = await all(
    `SELECT p.*, m.role,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.completed = 0) AS open_task_count,
            (SELECT COUNT(*) FROM project_members pm WHERE pm.project_id = p.id) AS member_count
     FROM projects p
     JOIN project_members m ON m.project_id = p.id
     WHERE m.user_id = ?
     ORDER BY p.position ASC, p.created_at ASC`,
    [userId]
  )

  return rows.map(mapProject)
}

/**
 * Verifică apartenența la proiect și rolul minim necesar.
 * Întoarce proiectul împreună cu rolul utilizatorului.
 */
export async function requireMembership(projectId, userId, minimumRole = 'viewer') {
  const row = await get(
    `SELECT p.*, m.role FROM projects p
     JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
     WHERE p.id = ?`,
    [userId, projectId]
  )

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
  return transaction(async () => {
    const timestamp = nowIso()
    const last = await get(
      `SELECT MAX(p.position) AS max_position FROM projects p
       JOIN project_members m ON m.project_id = p.id
       WHERE m.user_id = ?`,
      [userId]
    )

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

    await run(
      `INSERT INTO projects (id, name, color, owner_id, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [project.id, project.name, project.color, userId, project.position, timestamp, timestamp]
    )

    await run(
      `INSERT INTO project_members (project_id, user_id, role, created_at) VALUES (?, ?, ?, ?)`,
      [project.id, userId, 'owner', timestamp]
    )

    await logActivity({
      projectId: project.id,
      actorId: userId,
      type: 'project.created',
      payload: { name }
    })

    return mapProject(project)
  })
}

export async function updateProject(projectId, userId, changes) {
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

  await run(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`, values)

  await logActivity({ projectId, actorId: userId, type: 'project.updated', payload: changes })

  return requireMembership(projectId, userId)
}

export function deleteProject(projectId) {
  return run('DELETE FROM projects WHERE id = ?', [projectId])
}

/* ---------------------------------------------------------------
   Membri
--------------------------------------------------------------- */
export async function listMembers(projectId) {
  const rows = await all(
    `SELECT m.role, m.created_at, u.id, u.email, u.name, u.avatar_hue
     FROM project_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.project_id = ?
     ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, u.name`,
    [projectId]
  )

  return rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      avatarHue: row.avatar_hue,
    role: row.role,
    joinedAt: row.created_at
  }))
}

export async function addMember(projectId, actorId, { email, role }) {
  const user = await findUserByEmail(email)
  if (!user) {
    throw HttpError.notFound('Nu există niciun cont cu această adresă de email')
  }

  const existing = await get(
    'SELECT 1 AS ok FROM project_members WHERE project_id = ? AND user_id = ?',
    [projectId, user.id]
  )

  if (existing) throw HttpError.conflict('Utilizatorul este deja membru al proiectului')

  await run(
    'INSERT INTO project_members (project_id, user_id, role, created_at) VALUES (?, ?, ?, ?)',
    [projectId, user.id, role, nowIso()]
  )

  await logActivity({
    projectId,
    actorId,
    type: 'member.added',
    payload: { userId: user.id, name: user.name, role }
  })

  return listMembers(projectId)
}

export async function updateMemberRole(projectId, actorId, memberId, role) {
  const project = await get('SELECT owner_id FROM projects WHERE id = ?', [projectId])

  if (project.owner_id === memberId && role !== 'owner') {
    throw HttpError.badRequest('Proprietarul proiectului nu își poate schimba rolul')
  }

  const result = await run(
    'UPDATE project_members SET role = ? WHERE project_id = ? AND user_id = ?',
    [role, projectId, memberId]
  )

  if (result.changes === 0) throw HttpError.notFound('Membrul nu face parte din proiect')

  await logActivity({
    projectId,
    actorId,
    type: 'member.role_changed',
    payload: { userId: memberId, role }
  })

  return listMembers(projectId)
}

export async function removeMember(projectId, actorId, memberId) {
  const project = await get('SELECT owner_id FROM projects WHERE id = ?', [projectId])

  if (project.owner_id === memberId) {
    throw HttpError.badRequest('Proprietarul nu poate fi eliminat din proiect')
  }

  const result = await run('DELETE FROM project_members WHERE project_id = ? AND user_id = ?', [
    projectId,
    memberId
  ])

  if (result.changes === 0) throw HttpError.notFound('Membrul nu face parte din proiect')

  await logActivity({ projectId, actorId, type: 'member.removed', payload: { userId: memberId } })

  return listMembers(projectId)
}
