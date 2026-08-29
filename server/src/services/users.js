import { getDb } from '../db/index.js'
import { avatarHue, hashPassword, newId, verifyPassword } from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'

/** Forma publică a unui utilizator (fără hash-ul parolei). */
export function toPublicUser(row) {
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarHue: row.avatar_hue
  }
}

export function findUserByEmail(email) {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase()) ?? null
}

export function findUserById(id) {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) ?? null
}

export function createUser({ email, name, password }) {
  const db = getDb()

  if (findUserByEmail(email)) {
    throw HttpError.conflict('Există deja un cont cu această adresă de email')
  }

  const user = {
    id: newId(),
    email: email.toLowerCase(),
    name,
    password_hash: hashPassword(password),
    avatar_hue: avatarHue(email),
    created_at: new Date().toISOString()
  }

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, avatar_hue, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(user.id, user.email, user.name, user.password_hash, user.avatar_hue, user.created_at)

  return user
}

export function authenticate({ email, password }) {
  const user = findUserByEmail(email)

  // Verificăm parola chiar și pentru utilizatori inexistenți, ca timpul de răspuns
  // să nu dezvăluie dacă adresa există în baza de date.
  const stored = user?.password_hash ?? 'scrypt$0000$0000'
  const ok = verifyPassword(password, stored)

  if (!user || !ok) {
    throw HttpError.unauthorized('Email sau parolă incorectă')
  }

  return user
}
