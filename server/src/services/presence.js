import { run } from '../db/index.js'

/**
 * Prezența utilizatorilor: cine e online și pe ce pagini stă.
 *
 * WebSocket-ul ar spune singur cine e conectat, dar pe Vercel nu există, așa că
 * sursa comună este `users.last_seen_at`, împrospătat de orice cerere
 * autentificată și de semnalul pe care clientul îl trimite periodic.
 */

/** Cât timp după ultimul semn de viață un utilizator e considerat online. */
export const ONLINE_WINDOW_MS = 5 * 60 * 1000

/** Cel mult o scriere pe minut per utilizator, oricâte cereri ar face. */
const TOUCH_INTERVAL_MS = 60 * 1000

/** Un minut de prezență nu se poate număra de două ori, nici din două file deschise. */
const MINUTE_INTERVAL_MS = 50 * 1000

const lastTouch = new Map()
const lastMinute = new Map()

/** Secțiunile aplicației pentru care se măsoară prezența — numele rutelor din client. */
export const PAGES = [
  'dashboard',
  'today',
  'calendar',
  'focus',
  'stats',
  'projects',
  'project',
  'profile',
  'settings',
  'welcome',
  'admin',
  'other'
]

const nowIso = () => new Date().toISOString()
const today = () => nowIso().slice(0, 10)

/**
 * Marchează utilizatorul ca activ. Apelat din middleware-ul de autentificare,
 * deci trebuie să fie ieftin: memoria locală filtrează aproape toate apelurile.
 */
export async function touchLastSeen(userId) {
  const now = Date.now()
  if (now - (lastTouch.get(userId) ?? 0) < TOUCH_INTERVAL_MS) return

  lastTouch.set(userId, now)
  await run('UPDATE users SET last_seen_at = ? WHERE id = ?', [nowIso(), userId])
}

/**
 * Semnalul trimis de client: la fiecare schimbare de pagină (`navigated`) și
 * la un minut cât fila e vizibilă.
 */
export async function recordHeartbeat(userId, { page, navigated }) {
  const now = Date.now()
  const countMinute = !navigated && now - (lastMinute.get(userId) ?? 0) >= MINUTE_INTERVAL_MS
  if (countMinute) lastMinute.set(userId, now)

  lastTouch.set(userId, now)
  await run('UPDATE users SET last_seen_at = ?, last_page = ? WHERE id = ?', [nowIso(), page, userId])

  if (!navigated && !countMinute) return

  await run(
    `INSERT INTO page_activity (user_id, day, page, visits, minutes) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (user_id, day, page)
     DO UPDATE SET visits = visits + excluded.visits, minutes = minutes + excluded.minutes`,
    [userId, today(), page, navigated ? 1 : 0, countMinute ? 1 : 0]
  )
}

/** Uită contoarele din memorie (folosit în teste). */
export function resetPresence() {
  lastTouch.clear()
  lastMinute.clear()
}
