import {
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHash
} from 'node:crypto'
import { config } from '../config.js'

/* ---------------------------------------------------------------
   Identificatori
--------------------------------------------------------------- */
export const newId = () => randomUUID()

/* ---------------------------------------------------------------
   Parole — scrypt cu sare per utilizator (fără dependențe native)
--------------------------------------------------------------- */
const SCRYPT_KEYLEN = 64

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password, stored) {
  const [scheme, salt, expected] = String(stored).split('$')
  if (scheme !== 'scrypt' || !salt || !expected) return false

  const derived = scryptSync(password, salt, SCRYPT_KEYLEN)
  const expectedBuffer = Buffer.from(expected, 'hex')

  if (derived.length !== expectedBuffer.length) return false
  return timingSafeEqual(derived, expectedBuffer)
}

/* ---------------------------------------------------------------
   Token-uri JWT (HS256) semnate cu node:crypto
--------------------------------------------------------------- */
const base64url = (input) =>
  Buffer.from(input).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

const fromBase64url = (input) =>
  Buffer.from(input.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8')

const sign = (data) => base64url(createHmac('sha256', config.jwtSecret).update(data).digest())

/**
 * Creează un token semnat.
 * @param {object} payload date incluse în token
 * @param {number} ttlSeconds durata de viață în secunde
 */
export function signToken(payload, ttlSeconds) {
  const issuedAt = Math.floor(Date.now() / 1000)
  const body = { ...payload, iat: issuedAt, exp: issuedAt + ttlSeconds }

  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const claims = base64url(JSON.stringify(body))
  const signature = sign(`${header}.${claims}`)

  return `${header}.${claims}.${signature}`
}

/**
 * Verifică semnătura și expirarea. Întoarce payload-ul sau null.
 */
export function verifyToken(token) {
  if (typeof token !== 'string') return null

  const parts = token.split('.')
  if (parts.length !== 3) return null

  const [header, claims, signature] = parts
  const expected = sign(`${header}.${claims}`)

  const given = Buffer.from(signature)
  const wanted = Buffer.from(expected)
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null

  try {
    const payload = JSON.parse(fromBase64url(claims))
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

/* ---------------------------------------------------------------
   Refresh tokens — random opac, stocat doar ca hash
--------------------------------------------------------------- */
export const newRefreshToken = () => randomBytes(32).toString('hex')

export const hashRefreshToken = (token) => createHash('sha256').update(token).digest('hex')

/** Nuanță stabilă pentru avatarul generat din email. */
export function avatarHue(email) {
  const digest = createHash('sha256').update(email.toLowerCase()).digest()
  return digest[0] % 360
}
