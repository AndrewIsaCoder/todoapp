import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

/** Nu atingem rețeaua: verificăm doar ce trimite store-ul. */
const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn()
}))

vi.mock('@/lib/api', () => ({
  api: apiMock,
  ApiError: class ApiError extends Error {},
  getSession: () => null,
  setSession: vi.fn(),
  setConnectionId: vi.fn(),
  onSessionExpired: vi.fn()
}))

import { useAuthStore } from '@/stores/auth'
import { useTimerStore } from '@/stores/timer'

/** Preferințe scurte, ca testele să nu numere 25 de minute. */
function setPreferences() {
  localStorage.setItem(
    'taskflow.preferences',
    JSON.stringify({ focusMinutes: 5, shortBreakMinutes: 1, longBreakMinutes: 5, roundsBeforeLongBreak: 2, soundEnabled: false, autoStartBreaks: false })
  )
}

describe('cronometrul pomodoro', () => {
  beforeEach(() => {
    localStorage.clear()
    setPreferences()
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
    apiMock.post.mockResolvedValue({ task: null, entries: [] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('pornește de la durata din preferințe', () => {
    const timer = useTimerStore()

    expect(timer.phase).toBe('focus')
    expect(timer.remaining).toBe(300)
    expect(timer.isIdle).toBe(true)
  })

  it('scade timpul rămas cât rulează', async () => {
    const timer = useTimerStore()
    timer.start()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(timer.running).toBe(true)
    expect(timer.remaining).toBe(240)
    expect(timer.progress).toBeCloseTo(0.2, 5)
  })

  it('pauza păstrează timpul rămas', async () => {
    const timer = useTimerStore()
    timer.start()
    await vi.advanceTimersByTimeAsync(30_000)
    timer.pause()

    await vi.advanceTimersByTimeAsync(120_000)

    expect(timer.running).toBe(false)
    expect(timer.remaining).toBe(270)
  })

  it('trece pe pauză scurtă la finalul sesiunii și înregistrează timpul', async () => {
    const auth = useAuthStore()
    auth.user = {
      id: 'u1',
      email: 'a@b.ro',
      name: 'Test',
      avatarHue: 0,
      isAdmin: false,
      roleTitle: '',
      bio: '',
      timezone: '',
      preferences: JSON.parse(localStorage.getItem('taskflow.preferences') as string),
      onboardedAt: null,
      createdAt: new Date().toISOString()
    }

    const timer = useTimerStore()
    timer.attach({ id: 'task-1', title: 'Scrie raportul' })
    timer.start()

    await vi.advanceTimersByTimeAsync(300_000)

    expect(timer.phase).toBe('short')
    expect(timer.running).toBe(false)
    expect(timer.round).toBe(2)

    expect(apiMock.post).toHaveBeenCalledWith(
      '/api/me/focus',
      expect.objectContaining({ taskId: 'task-1', mode: 'focus', seconds: 300 })
    )
  })

  it('a patra rundă duce la pauza lungă', () => {
    const timer = useTimerStore()

    timer.skip() // termină prima sesiune -> pauză scurtă
    expect(timer.phase).toBe('short')

    timer.skip() // sare peste pauză -> sesiune nouă
    expect(timer.phase).toBe('focus')
    expect(timer.round).toBe(2)

    timer.skip() // a doua sesiune, cu roundsBeforeLongBreak = 2
    expect(timer.phase).toBe('long')
  })

  it('nu trimite nimic pe server dacă sesiunea este sărită', () => {
    const timer = useTimerStore()
    timer.skip()

    expect(apiMock.post).not.toHaveBeenCalled()
  })

  it('salvează starea local ca să supraviețuiască reîncărcării', () => {
    const timer = useTimerStore()
    timer.attach({ id: 'task-2', title: 'Altceva' })
    timer.start()

    const stored = JSON.parse(localStorage.getItem('taskflow.timer') as string)
    expect(stored.running).toBe(true)
    expect(stored.taskId).toBe('task-2')
    expect(stored.endsAt).toBeGreaterThan(Date.now())
  })
})
