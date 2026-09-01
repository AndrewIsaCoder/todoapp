import type { Accent, Preferences, Theme } from '@/types'

/**
 * Valorile implicite, identice cu cele din `server/src/lib/validate.js`.
 *
 * Clientul are nevoie de ele înainte de a ști cine este utilizatorul: tema se
 * aplică din prima cadră, iar paginile de autentificare nu au încă un cont.
 */
export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  accent: 'ink',
  density: 'comfortable',
  weekStart: 'monday',
  landing: 'dashboard',
  defaultPriority: 'Medium',

  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 20,
  roundsBeforeLongBreak: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  soundEnabled: true,
  desktopNotifications: false,

  dailyGoal: 5,
  weeklyFocusGoal: 500
}

export const THEME_OPTIONS: { value: Theme; label: string; hint: string }[] = [
  { value: 'system', label: 'Ca sistemul', hint: 'Urmează setarea din sistemul de operare' },
  { value: 'light', label: 'Deschisă', hint: 'Fundal alb, potrivit pentru lumină puternică' },
  { value: 'dark', label: 'Închisă', hint: 'Fundal întunecat, mai odihnitor seara' }
]

export const ACCENT_OPTIONS: { value: Accent; label: string; color: string }[] = [
  { value: 'ink', label: 'Cerneală', color: 'var(--text)' },
  { value: 'sky', label: 'Albastru', color: 'var(--color-sky)' },
  { value: 'violet', label: 'Violet', color: 'var(--color-violet)' },
  { value: 'emerald', label: 'Verde', color: 'var(--color-emerald)' },
  { value: 'amber', label: 'Chihlimbar', color: 'var(--color-amber)' },
  { value: 'rose', label: 'Roșu', color: 'var(--color-rose)' }
]

/** Ruta pe care se deschide aplicația, în funcție de preferința aleasă. */
export const LANDING_ROUTES: Record<Preferences['landing'], string> = {
  dashboard: '/panou',
  today: '/azi',
  projects: '/proiecte'
}

const CACHE_KEY = 'taskflow.preferences'

/**
 * Preferințele păstrate local.
 *
 * Contul rămâne sursa de adevăr, dar copia locală lasă tema să se aplice
 * instant la deschiderea aplicației, înainte de răspunsul serverului.
 */
export function readCachedPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<Preferences>) } : { ...DEFAULT_PREFERENCES }
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

export function cachePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(preferences))
  } catch {
    /* stocare indisponibilă — rămân doar în memorie */
  }
}
