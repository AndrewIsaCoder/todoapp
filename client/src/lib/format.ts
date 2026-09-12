const DAY = 24 * 60 * 60 * 1000

const dateFormatter = new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'short' })
const dateTimeFormatter = new Intl.DateTimeFormat('ro-RO', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit'
})

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

/**
 * Data de azi ca AAAA-LL-ZZ, în fusul local.
 *
 * `toISOString()` ar da data în UTC, ceea ce înseamnă ziua greșită în intervalul
 * dintre miezul nopții local și cel UTC — exact ca valorile din `<input type="date">`,
 * care sunt tot locale.
 */
export function todayIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** Diferența în zile calendaristice între o dată AAAA-LL-ZZ și azi. */
export function daysUntil(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  const target = new Date(year, (month ?? 1) - 1, day ?? 1)
  return Math.round((target.getTime() - startOfDay(new Date()).getTime()) / DAY)
}

/** „Azi”, „Mâine”, „acum 3 zile” sau data scurtă pentru termene îndepărtate. */
export function formatDueDate(isoDate: string): string {
  const diff = daysUntil(isoDate)

  if (diff === 0) return 'Azi'
  if (diff === 1) return 'Mâine'
  if (diff === -1) return 'Ieri'
  if (diff < -1 && diff > -7) return `acum ${Math.abs(diff)} zile`
  if (diff > 1 && diff < 7) return `în ${diff} zile`

  const [year, month, day] = isoDate.split('-').map(Number)
  return dateFormatter.format(new Date(year, (month ?? 1) - 1, day ?? 1))
}

export const isOverdue = (isoDate: string | null, completed: boolean) =>
  Boolean(isoDate) && !completed && daysUntil(isoDate as string) < 0

/** Timp relativ pentru jurnal: „acum câteva secunde”, „acum 5 min”, „acum 2 h”. */
export function formatRelativeTime(isoTimestamp: string): string {
  const elapsed = Date.now() - new Date(isoTimestamp).getTime()
  const minutes = Math.floor(elapsed / 60000)

  if (minutes < 1) return 'chiar acum'
  if (minutes < 60) return `acum ${minutes} min`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `acum ${hours} h`

  const days = Math.floor(hours / 24)
  if (days < 7) return `acum ${days} ${days === 1 ? 'zi' : 'zile'}`

  return dateTimeFormatter.format(new Date(isoTimestamp))
}

export const PRIORITY_LABELS = { High: 'Ridicată', Medium: 'Medie', Low: 'Scăzută' } as const
export const ROLE_LABELS = { owner: 'Proprietar', editor: 'Editor', viewer: 'Vizualizare' } as const

/** Traduce o intrare din jurnalul de activitate într-o propoziție. */
export function describeActivity(type: string, payload: Record<string, unknown>): string {
  const title = typeof payload.title === 'string' ? `„${payload.title}”` : 'o sarcină'
  const name = typeof payload.name === 'string' ? payload.name : 'un membru'

  switch (type) {
    case 'project.created':
      return 'a creat proiectul'
    case 'project.updated':
      return 'a actualizat proiectul'
    case 'member.added':
      return `l-a adăugat pe ${name} în proiect`
    case 'member.removed':
      return 'a eliminat un membru din proiect'
    case 'member.role_changed':
      return 'a schimbat rolul unui membru'
    case 'task.created':
      return `a adăugat ${title}`
    case 'task.updated':
      return `a modificat ${title}`
    case 'task.completed':
      return `a finalizat ${title}`
    case 'task.reopened':
      return `a redeschis ${title}`
    case 'task.deleted':
      return `a șters ${title}`
    case 'task.moved':
      return `a mutat ${title}`
    case 'comment.added':
      return `a comentat la ${title}`
    default:
      return 'a făcut o modificare'
  }
}

/* ---------------------------------------------------------------
   Timp lucrat
--------------------------------------------------------------- */

/** Secunde ca ceas: 25:00 sau 1:05:30. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`
}

/** Durată pe scurt, pentru rezumate: „2 h 15 m”, „45 m”, „—”. */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60)
  if (minutes < 1) return '—'
  if (minutes < 60) return `${minutes} m`

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} m`
}

/* ---------------------------------------------------------------
   Calendar
--------------------------------------------------------------- */
const monthFormatter = new Intl.DateTimeFormat('ro-RO', { month: 'long', year: 'numeric' })
const dayNameFormatter = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' })

/** „septembrie 2026” */
export const formatMonth = (date: Date): string => monthFormatter.format(date)

/** „marți, 1 septembrie” */
export function formatDayName(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return dayNameFormatter.format(new Date(year, (month ?? 1) - 1, day ?? 1))
}

/** Data ca AAAA-LL-ZZ, în fusul local (nu UTC, ca `toISOString`). */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Data de peste `offset` zile față de azi, ca AAAA-LL-ZZ. */
export function isoDateIn(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return toIsoDate(date)
}

export const WEEKDAYS_MONDAY = ['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du'] as const
export const WEEKDAYS_SUNDAY = ['Du', 'Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ'] as const

/**
 * Zilele afișate într-o lună: 6 rânduri de câte 7, cu zilele vecine incluse
 * ca grila să fie completă.
 */
export function monthGrid(year: number, month: number, weekStart: 'monday' | 'sunday' = 'monday') {
  const first = new Date(year, month, 1)
  const offset = weekStart === 'monday' ? (first.getDay() + 6) % 7 : first.getDay()

  const start = new Date(year, month, 1 - offset)

  return Array.from({ length: 42 }, (unused, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    return {
      iso: toIsoDate(date),
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      isToday: toIsoDate(date) === todayIso(),
      isWeekend: date.getDay() === 0 || date.getDay() === 6
    }
  })
}

/** Salutul potrivit orei curente. */
export function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return 'Noapte bună'
  if (hour < 12) return 'Bună dimineața'
  if (hour < 18) return 'Bună ziua'
  return 'Bună seara'
}

/**
 * Data de peste `offset` zile față de una dată, tot ca AAAA-LL-ZZ.
 *
 * `new Date('2026-09-01')` ar fi interpretată ca UTC, deci construim data
 * explicit din componente, în fusul local.
 */
export function addDays(isoDate: string, offset: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return toIsoDate(new Date(year, (month ?? 1) - 1, (day ?? 1) + offset))
}

/* ---------------------------------------------------------------
   Panoul de administrare
--------------------------------------------------------------- */

/** Tipurile de acțiuni din jurnal, ca etichete scurte pentru clasamente. */
export const ACTION_LABELS: Record<string, string> = {
  'task.created': 'Sarcini create',
  'task.completed': 'Sarcini finalizate',
  'task.updated': 'Sarcini modificate',
  'task.reopened': 'Sarcini redeschise',
  'task.moved': 'Sarcini reordonate',
  'task.deleted': 'Sarcini șterse',
  'comment.added': 'Comentarii',
  'project.created': 'Proiecte create',
  'project.updated': 'Proiecte modificate',
  'member.added': 'Membri adăugați',
  'member.removed': 'Membri eliminați',
  'member.role_changed': 'Roluri schimbate',
  'focus.session': 'Sesiuni de concentrare'
}

export const actionLabel = (type: string | null): string =>
  type ? (ACTION_LABELS[type] ?? type) : '—'

/** Numele rutelor din client, așa cum le raportează semnalul de prezență. */
export const PAGE_LABELS: Record<string, string> = {
  dashboard: 'Panou',
  today: 'Azi',
  calendar: 'Calendar',
  focus: 'Focus',
  stats: 'Statistici',
  projects: 'Proiecte',
  project: 'Proiect',
  profile: 'Profil',
  settings: 'Setări',
  welcome: 'Bun venit',
  admin: 'Admin',
  other: 'Altă pagină'
}

export const pageLabel = (page: string | null): string => (page ? (PAGE_LABELS[page] ?? page) : '—')
