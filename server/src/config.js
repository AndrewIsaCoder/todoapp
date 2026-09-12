import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const isTest = process.env.NODE_ENV === 'test'

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT) || 3001,

  /** Fișierul SQLite. În teste folosim o bază în memorie. */
  databaseFile:
    process.env.DATABASE_FILE ?? (isTest ? ':memory:' : path.join(serverRoot, '..', 'data', 'taskflow.db')),

  /**
   * Secretul pentru semnarea token-urilor. În producție trebuie setat explicit;
   * în dezvoltare generăm unul aleator la pornire (invalidează sesiunile la restart).
   */
  jwtSecret: process.env.JWT_SECRET ?? randomBytes(32).toString('hex'),

  accessTokenTtl: 15 * 60, // 15 minute
  refreshTokenTtl: 30 * 24 * 60 * 60, // 30 de zile

  /**
   * Turso (libSQL) pentru mediile fără disc, ca Vercel.
   * Dacă URL-ul lipsește, se folosește fișierul SQLite local.
   */
  turso: {
    url: process.env.TURSO_DATABASE_URL ?? '',
    token: process.env.TURSO_AUTH_TOKEN ?? ''
  },

  /**
   * Folderul cu clientul construit. Dacă există, același proces servește și
   * interfața, nu doar API-ul — o singură adresă, fără CORS.
   */
  clientDir: process.env.CLIENT_DIR ?? path.join(serverRoot, '..', 'client', 'dist'),

  /**
   * Conturile care au mereu acces la panoul de administrare, după email.
   * Așa se numește primul administrator; restul pot fi promovați din panou.
   */
  adminEmails: (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),

  /** Originile acceptate pentru clientul de dezvoltare. */
  clientOrigins: (process.env.CLIENT_ORIGINS ?? 'http://localhost:5173,http://localhost:5174')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

if (config.env === 'production' && !process.env.JWT_SECRET) {
  console.warn(
    '[config] JWT_SECRET nu este setat. Sesiunile devin invalide la fiecare repornire.'
  )
}
