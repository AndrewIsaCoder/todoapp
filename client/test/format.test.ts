import { describe, expect, it } from 'vitest'
import { daysUntil, describeActivity, formatDueDate, isOverdue } from '@/lib/format'

/** Data locală de peste `offsetDays` zile, ca AAAA-LL-ZZ. */
const iso = (offsetDays: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

describe('formatarea datelor', () => {
  it('numără zilele calendaristice până la un termen', () => {
    expect(daysUntil(iso(0))).toBe(0)
    expect(daysUntil(iso(3))).toBe(3)
    expect(daysUntil(iso(-2))).toBe(-2)
  })

  it('traduce termenele apropiate în cuvinte', () => {
    expect(formatDueDate(iso(0))).toBe('Azi')
    expect(formatDueDate(iso(1))).toBe('Mâine')
    expect(formatDueDate(iso(-1))).toBe('Ieri')
    expect(formatDueDate(iso(3))).toBe('în 3 zile')
    expect(formatDueDate(iso(-3))).toBe('acum 3 zile')
  })

  it('folosește data scurtă pentru termene îndepărtate', () => {
    expect(formatDueDate('2027-03-14')).toMatch(/14/)
  })

  it('marchează întârzierea doar pentru sarcinile nefinalizate', () => {
    expect(isOverdue(iso(-1), false)).toBe(true)
    expect(isOverdue(iso(-1), true)).toBe(false)
    expect(isOverdue(iso(1), false)).toBe(false)
    expect(isOverdue(null, false)).toBe(false)
  })
})

describe('descrierea activității', () => {
  it('formulează propoziții pentru tipurile cunoscute', () => {
    expect(describeActivity('task.created', { title: 'Raport' })).toBe('a adăugat „Raport”')
    expect(describeActivity('task.completed', { title: 'Raport' })).toBe('a finalizat „Raport”')
    expect(describeActivity('member.added', { name: 'Maria' })).toBe(
      'l-a adăugat pe Maria în proiect'
    )
  })

  it('are un text implicit pentru tipurile necunoscute', () => {
    expect(describeActivity('ceva.nou', {})).toBe('a făcut o modificare')
  })
})
