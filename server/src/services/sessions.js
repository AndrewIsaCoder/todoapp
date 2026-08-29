import { getDb } from '../db/index.js'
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
export function issueSession(user, userAgent) {
  const db = getDb()
  const refreshToken = newRefreshToken()
  const expiresAt = new Date(Date.now() + config.refreshTokenTtl * 1000).toISOString()

  const sessionId = newId()
  db.prepare(
    `INSERT INTO sessions (id, user_id, refresh_hash, user_agent, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(sessionId, user.id, hashRefreshToken(refreshToken), userAgent ?? null, nowIso(), expiresAt)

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
export function rotateSession(refreshToken, userAgent) {
  const db = getDb()
  const session = db
    .prepare('SELECT * FROM sessions WHERE refresh_hash = ?')
    .get(hashRefreshToken(refreshToken ?? ''))

  if (!session || session.revoked_at || session.expires_at < nowIso()) {
    throw HttpError.unauthorized('Sesiune expirată. Autentifică-te din nou.')
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id)
  if (!user) throw HttpError.unauthorized('Sesiune invalidă')

  db.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').run(nowIso(), session.id)

  return { user, tokens: issueSession(user, userAgent) }
}

/** Revocă sesiunea asociată unui refresh token (logout). */
export function revokeSession(refreshToken) {
  getDb()
    .prepare('UPDATE sessions SET revoked_at = ? WHERE refresh_hash = ? AND revoked_at IS NULL')
    .run(nowIso(), hashRefreshToken(refreshToken ?? ''))
}

/** Verifică dacă sesiunea din access token mai este activă. */
export function isSessionActive(sessionId) {
  const session = getDb().prepare('SELECT revoked_at, expires_at FROM sessions WHERE id = ?').get(sessionId)
  return Boolean(session) && !session.revoked_at && session.expires_at > nowIso()
}
