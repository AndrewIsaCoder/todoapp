import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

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

import { useSettingsStore } from '@/stores/settings'

describe('preferințele de aspect', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('pornește de la valorile implicite', () => {
    const settings = useSettingsStore()

    expect(settings.preferences.theme).toBe('system')
    expect(settings.preferences.accent).toBe('ink')
  })

  it('scrie tema aleasă în atributele paginii', async () => {
    const settings = useSettingsStore()

    await settings.update({ theme: 'dark', accent: 'sky', density: 'compact' })
    await nextTick()

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.accent).toBe('sky')
    expect(document.documentElement.dataset.density).toBe('compact')
    expect(settings.isDark).toBe(true)
  })

  it('modul „ca sistemul” nu lasă niciun atribut de temă', async () => {
    const settings = useSettingsStore()

    await settings.update({ theme: 'light' })
    expect(document.documentElement.dataset.theme).toBe('light')

    await settings.update({ theme: 'system' })
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('păstrează preferințele local pentru următoarea deschidere', async () => {
    const settings = useSettingsStore()
    await settings.update({ accent: 'violet' })

    const stored = JSON.parse(localStorage.getItem('taskflow.preferences') as string)
    expect(stored.accent).toBe('violet')
  })

  it('nu trimite nimic pe server cât timp nu există cont', async () => {
    const settings = useSettingsStore()
    await settings.update({ theme: 'dark' })

    expect(apiMock.patch).not.toHaveBeenCalled()
  })
})
