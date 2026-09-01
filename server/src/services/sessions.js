import { all, get, run } from '../db/index.js'
import { config } from '../config.js'
import {
  hashRefreshToken,
  newId,
  newRefreshToken,
  signToken
} from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'

const nowIso = () => new Date().toISOString()

/** Creează o sesiune nouă și întoarce perechea de token-uri. */
export async function issueSession(user, userAgent) {
  const refreshToken = newRefreshToken()
  const expiresAt = new Date(Date.now() + config.refreshTokenTtl * 1000).toISOString()

  const sessionId = newId()
  await run(
    `INSERT INTO sessions (id, user_id, refresh_hash, user_agent, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sessionId, user.id, hashRefreshToken(refreshToken), userAgent ?? null, nowIso(), expiresAt]
  )

  return {
    accessToken: signToken({ sub: user.id, sid: sessionId }, config.accessTokenTtl),
    refreshToken,
    expiresIn: config.accessTokenTtl
  }
}

/**
 * Schimbă un refresh token valid pe o pereche nouă (rotație).
 * Token-ul vechi este revocat imediat, deci refolosirea lui eșuează.
 */
export async function rotateSession(refreshToken, userAgent) {
  const session = await get('SELECT * FROM sessions WHERE refresh_hash = ?', [
    hashRefreshToken(refreshToken ?? '')
  ])

  if (!session || session.revoked_at || session.expires_at < nowIso()) {
    throw HttpError.unauthorized('Sesiune expirată. Autentifică-te din nou.')
  }

  const user = await get('SELECT * FROM users WHERE id = ?', [session.user_id])
  if (!user) throw HttpError.unauthorized('Sesiune invalidă')

  await run('UPDATE sessions SET revoked_at = ? WHERE id = ?', [nowIso(), session.id])

  return { user, tokens: await issueSession(user, userAgent) }
}

/** Revocă sesiunea asociată unui refresh token (logout). */
export function revokeSession(refreshToken) {
  return run('UPDATE sessions SET revoked_at = ? WHERE refresh_hash = ? AND revoked_at IS NULL', [
    nowIso(),
    hashRefreshToken(refreshToken ?? '')
  ])
}

/** Verifică dacă sesiunea din access token mai este activă. */
export async function isSessionActive(sessionId) {
  const session = await get('SELECT revoked_at, expires_at FROM sessions WHERE id = ?', [sessionId])
  return Boolean(session) && !session.revoked_at && session.expires_at > nowIso()
}

/* ---------------------------------------------------------------
   Sesiunile active ale unui utilizator
--------------------------------------------------------------- */

/** Rezumat citibil al dispozitivului, dedus din user agent. */
function describeDevice(userAgent) {
  const agent = userAgent ?? ''
  if (!agent) return 'Dispozitiv necunoscut'

  const browser =
    /Edg\//.test(agent) ? 'Edge'
    : /OPR\//.test(agent) ? 'Opera'
    : /Firefox\//.test(agent) ? 'Firefox'
    : /Chrome\//.test(agent) ? 'Chrome'
    : /Safari\//.test(agent) ? 'Safari'
    : 'Browser'

  const platform =
    /Windows/.test(agent) ? 'Windows'
    : /Android/.test(agent) ? 'Android'
    : /iPhone|iPad/.test(agent) ? 'iOS'
    : /Mac OS X/.test(agent) ? 'macOS'
    : /Linux/.test(agent) ? 'Linux'
    : 'necunoscut'

  return `${browser} · ${platform}`
}

/** Sesiunile încă valabile, cea mai recentă prima. */
export async function listSessions(userId, currentSessionId = null) {
  const rows = await all(
    `SELECT id, user_agent, created_at, expires_at FROM sessions
     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC`,
    [userId, nowIso()]
  )

  return rows.map((row) => ({
    id: row.id,
    device: describeDevice(row.user_agent),
    userAgent: row.user_agent ?? '',
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    current: row.id === currentSessionId
  }))
}

/** Închide o sesiune anume a utilizatorului (deconectează acel dispozitiv). */
export async function revokeSessionById(userId, sessionId) {
  const result = await run(
    'UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
    [nowIso(), sessionId, userId]
  )

  if (result.changes === 0) throw HttpError.notFound('Sesiunea nu există sau este deja închisă')
}

/** Închide toate sesiunile în afară de cea curentă (folosit la schimbarea parolei). */
export function revokeOtherSessions(userId, keepSessionId) {
  return run(
    `UPDATE sessions SET revoked_at = ?
     WHERE user_id = ? AND revoked_at IS NULL AND id <> ?`,
    [nowIso(), userId, keepSessionId ?? '']
  )
}
