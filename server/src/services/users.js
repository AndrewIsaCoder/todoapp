import { config } from '../config.js'
import { get, run } from '../db/index.js'
import { avatarHue, hashPassword, newId, verifyPassword } from '../lib/crypto.js'
import { HttpError } from '../lib/errors.js'
import { DEFAULT_PREFERENCES, mergePreferences } from '../lib/validate.js'

/** Emailurile din `ADMIN_EMAILS` sunt administratori chiar dacă baza nu știe asta. */
export const isConfiguredAdmin = (row) => config.adminEmails.includes(String(row?.email).toLowerCase())

export const isAdmin = (row) => Boolean(row) && (Number(row.is_admin) === 1 || isConfiguredAdmin(row))

/** Forma publică a unui utilizator (fără hash-ul parolei). */
export function toPublicUser(row) {
  if (!row) return null
  return {
    isAdmin: isAdmin(row),
    id: row.id,
    email: row.email,
    name: row.name,
    avatarHue: row.avatar_hue,
    roleTitle: row.role_title ?? '',
    bio: row.bio ?? '',
    timezone: row.timezone ?? '',
    preferences: mergePreferences(row.preferences),
    onboardedAt: row.onboarded_at ?? null,
    createdAt: row.created_at
  }
}

export function findUserByEmail(email) {
  return get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()])
}

export function findUserById(id) {
  return get('SELECT * FROM users WHERE id = ?', [id])
}

export async function createUser({ email, name, password }) {
  if (await findUserByEmail(email)) {
    throw HttpError.conflict('Există deja un cont cu această adresă de email')
  }

  const user = {
    id: newId(),
    email: email.toLowerCase(),
    name,
    password_hash: hashPassword(password),
    avatar_hue: avatarHue(email),
    preferences: JSON.stringify(DEFAULT_PREFERENCES),
    created_at: new Date().toISOString()
  }

  await run(
    `INSERT INTO users (id, email, name, password_hash, avatar_hue, preferences, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      user.email,
      user.name,
      user.password_hash,
      user.avatar_hue,
      user.preferences,
      user.created_at
    ]
  )

  return user
}

export async function authenticate({ email, password }) {
  const user = await findUserByEmail(email)

  // Verificăm parola chiar și pentru utilizatori inexistenți, ca timpul de răspuns
  // să nu dezvăluie dacă adresa există în baza de date.
  const stored = user?.password_hash ?? 'scrypt$0000$0000'
  const ok = verifyPassword(password, stored)

  if (!user || !ok) {
    throw HttpError.unauthorized('Email sau parolă incorectă')
  }

  return user
}

/* ---------------------------------------------------------------
   Profil
--------------------------------------------------------------- */
const PROFILE_COLUMNS = {
  name: 'name',
  roleTitle: 'role_title',
  bio: 'bio',
  timezone: 'timezone',
  avatarHue: 'avatar_hue'
}

/** Actualizează datele de profil trimise; emailul nu se schimbă de aici. */
export async function updateProfile(userId, changes) {
  const fields = []
  const values = []

  for (const [key, column] of Object.entries(PROFILE_COLUMNS)) {
    if (changes[key] === undefined) continue
    fields.push(`${column} = ?`)
    values.push(changes[key])
  }

  if (fields.length > 0) {
    values.push(userId)
    await run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values)
  }

  return findUserById(userId)
}

/** Suprascrie doar preferințele trimise, peste cele existente. */
export async function updatePreferences(userId, patch) {
  const user = await findUserById(userId)
  if (!user) throw HttpError.unauthorized('Utilizatorul nu mai există')

  const next = mergePreferences({ ...mergePreferences(user.preferences), ...patch })
  await run('UPDATE users SET preferences = ? WHERE id = ?', [JSON.stringify(next), userId])

  return next
}

/** Schimbă parola după ce o verifică pe cea actuală. */
export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await findUserById(userId)
  if (!user) throw HttpError.unauthorized('Utilizatorul nu mai există')

  if (!verifyPassword(currentPassword, user.password_hash)) {
    throw HttpError.badRequest('Parola actuală nu este corectă', [
      { field: 'currentPassword', message: 'Parola actuală nu este corectă' }
    ])
  }

  if (verifyPassword(newPassword, user.password_hash)) {
    throw HttpError.badRequest('Parola nouă trebuie să fie diferită de cea actuală', [
      { field: 'newPassword', message: 'Alege o parolă diferită de cea actuală' }
    ])
  }

  await run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(newPassword), userId])
  return findUserById(userId)
}

/** Marchează (sau anulează) parcurgerea ghidului de bun venit. */
export async function setOnboarded(userId, completed) {
  await run('UPDATE users SET onboarded_at = ? WHERE id = ?', [
    completed ? new Date().toISOString() : null,
    userId
  ])

  return findUserById(userId)
}
