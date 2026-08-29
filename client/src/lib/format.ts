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
