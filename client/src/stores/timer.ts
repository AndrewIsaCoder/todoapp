import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import type { Task, TimeEntry } from '@/types'

export type Phase = 'focus' | 'short' | 'long'

export const PHASE_LABELS: Record<Phase, string> = {
  focus: 'Concentrare',
  short: 'Pauză scurtă',
  long: 'Pauză lungă'
}

const STORAGE_KEY = 'taskflow.timer'

interface StoredTimer {
  phase: Phase
  running: boolean
  remaining: number
  endsAt: number | null
  round: number
  taskId: string | null
  taskTitle: string | null
}

/**
 * Cronometrul pomodoro.
 *
 * Timpul rămas se calculează din momentul de final, nu prin scăderea unui
 * contor: dacă fila stă în fundal și browserul rărește temporizatoarele,
 * ceasul rămâne corect la revenire. Starea este salvată local, deci o
 * reîncărcare a paginii nu pierde sesiunea în curs.
 */
export const useTimerStore = defineStore('timer', () => {
  const auth = useAuthStore()
  const settings = useSettingsStore()
  const ui = useUiStore()

  const phase = ref<Phase>('focus')
  const running = ref(false)
  const round = ref(1)
  const taskId = ref<string | null>(null)
  const taskTitle = ref<string | null>(null)
  const entries = ref<TimeEntry[]>([])

  /** Momentul (ms) la care se încheie faza curentă; `null` cât timp e pe pauză. */
  const endsAt = ref<number | null>(null)
  const remaining = ref(durationOf('focus'))
  /** Ora curentă, împrospătată de ceas — hrănește acele ceasului analogic. */
  const now = ref(Date.now())

  function durationOf(value: Phase): number {
    const preferences = settings.preferences
    if (value === 'focus') return preferences.focusMinutes * 60
    if (value === 'short') return preferences.shortBreakMinutes * 60
    return preferences.longBreakMinutes * 60
  }

  const total = computed(() => durationOf(phase.value))
  const progress = computed(() =>
    total.value === 0 ? 0 : Math.min(1, Math.max(0, 1 - remaining.value / total.value))
  )
  const isFocus = computed(() => phase.value === 'focus')
  const isIdle = computed(() => !running.value && remaining.value === total.value)

  /* ---------------------------------------------------------------
     Ceasul
  --------------------------------------------------------------- */
  let ticker: ReturnType<typeof setInterval> | null = null

  function tick() {
    now.value = Date.now()
    if (!running.value || endsAt.value === null) return

    const left = Math.round((endsAt.value - now.value) / 1000)
    remaining.value = Math.max(0, left)

    if (left <= 0) complete()
  }

  function ensureTicker() {
    ticker ??= setInterval(tick, 250)
  }

  function start() {
    if (running.value) return

    endsAt.value = Date.now() + remaining.value * 1000
    running.value = true
    ensureTicker()
    persist()
  }

  function pause() {
    if (!running.value) return

    remaining.value = Math.max(0, Math.round(((endsAt.value ?? Date.now()) - Date.now()) / 1000))
    running.value = false
    endsAt.value = null
    persist()
  }

  const toggle = () => (running.value ? pause() : start())

  /** Repornește faza curentă de la capăt. */
  function reset() {
    running.value = false
    endsAt.value = null
    remaining.value = total.value
    persist()
  }

  /** Trece la o fază anume, oprită, gata de pornit. */
  function setPhase(next: Phase, autoStart = false) {
    phase.value = next
    running.value = false
    endsAt.value = null
    remaining.value = durationOf(next)

    if (autoStart) start()
    else persist()
  }

  /** Sare peste faza curentă fără să o înregistreze ca lucrată. */
  function skip() {
    const upcoming = nextPhase()
    if (phase.value === 'focus') round.value += 1
    setPhase(upcoming, false)
  }

  function nextPhase(): Phase {
    if (phase.value !== 'focus') return 'focus'
    return round.value % settings.preferences.roundsBeforeLongBreak === 0 ? 'long' : 'short'
  }

  /* ---------------------------------------------------------------
     Sfârșitul unei faze
  --------------------------------------------------------------- */
  async function complete() {
    const finished = phase.value
    const seconds = total.value
    const startedAt = new Date(Date.now() - seconds * 1000).toISOString()

    running.value = false
    endsAt.value = null

    announce(finished)

    const upcoming = nextPhase()
    if (finished === 'focus') round.value += 1

    setPhase(
      upcoming,
      upcoming === 'focus' ? settings.preferences.autoStartFocus : settings.preferences.autoStartBreaks
    )

    if (finished === 'focus' && auth.isAuthenticated) {
      await logSession({ seconds, startedAt })
    }
  }

  /** Trimite sesiunea încheiată; sarcina primește timpul dacă a fost aleasă una. */
  async function logSession({ seconds, startedAt }: { seconds: number; startedAt: string }) {
    try {
      const data = await api.post<{ task: Task | null; entries: TimeEntry[] }>('/api/me/focus', {
        taskId: taskId.value,
        mode: 'focus',
        seconds,
        startedAt
      })
      entries.value = data.entries
      return data.task
    } catch {
      ui.error('Sesiunea nu a putut fi salvată pe server')
      return null
    }
  }

  /** Adaugă manual o sesiune, pentru timpul lucrat în afara aplicației. */
  async function logManual(minutes: number, note = '') {
    const data = await api.post<{ task: Task | null; entries: TimeEntry[] }>('/api/me/focus', {
      taskId: taskId.value,
      mode: 'focus',
      seconds: minutes * 60,
      note
    })
    entries.value = data.entries
  }

  async function fetchEntries(limit = 20) {
    const data = await api.get<{ entries: TimeEntry[] }>(`/api/me/time?limit=${limit}`)
    entries.value = data.entries
  }

  /* ---------------------------------------------------------------
     Anunțuri: sunet, notificare de sistem, mesaj în aplicație
  --------------------------------------------------------------- */
  function announce(finished: Phase) {
    const message =
      finished === 'focus'
        ? `Sesiune încheiată${taskTitle.value ? ` · ${taskTitle.value}` : ''}. Ia o pauză.`
        : 'Pauza s-a terminat. Înapoi la treabă.'

    ui.notify(message, 'success', 8000)
    if (settings.preferences.soundEnabled) chime()

    if (settings.preferences.desktopNotifications && typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        new Notification('TaskFlow', { body: message })
      }
    }
  }

  /** Trei note scurte din oscilatorul WebAudio — fără fișiere audio. */
  function chime() {
    try {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const context = new Context()

      ;[0, 0.18, 0.36].forEach((offset, index) => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()

        oscillator.type = 'sine'
        oscillator.frequency.value = [660, 880, 1040][index]
        gain.gain.setValueAtTime(0.0001, context.currentTime + offset)
        gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + offset + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.16)

        oscillator.connect(gain).connect(context.destination)
        oscillator.start(context.currentTime + offset)
        oscillator.stop(context.currentTime + offset + 0.18)
      })

      setTimeout(() => context.close(), 1200)
    } catch {
      /* fila nu permite sunet — anunțul rămâne vizual */
    }
  }

  /** Cere permisiunea pentru notificările de sistem. */
  async function requestNotifications(): Promise<boolean> {
    if (typeof Notification === 'undefined') return false
    if (Notification.permission === 'granted') return true

    const permission = await Notification.requestPermission()
    return permission === 'granted'
  }

  /* ---------------------------------------------------------------
     Sarcina cronometrată
  --------------------------------------------------------------- */
  function attach(task: Pick<Task, 'id' | 'title'> | null) {
    taskId.value = task?.id ?? null
    taskTitle.value = task?.title ?? null
    persist()
  }

  /** Pornește direct o sesiune de concentrare pe o sarcină. */
  function focusOn(task: Pick<Task, 'id' | 'title'>) {
    attach(task)
    setPhase('focus')
    start()
  }

  /* ---------------------------------------------------------------
     Salvare locală
  --------------------------------------------------------------- */
  function persist() {
    try {
      const state: StoredTimer = {
        phase: phase.value,
        running: running.value,
        remaining: remaining.value,
        endsAt: endsAt.value,
        round: round.value,
        taskId: taskId.value,
        taskTitle: taskTitle.value
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* stocare indisponibilă — cronometrul rămâne doar în memorie */
    }
  }

  function restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return

      const state = JSON.parse(raw) as StoredTimer
      phase.value = state.phase ?? 'focus'
      round.value = state.round ?? 1
      taskId.value = state.taskId ?? null
      taskTitle.value = state.taskTitle ?? null

      if (state.running && state.endsAt) {
        const left = Math.round((state.endsAt - Date.now()) / 1000)
        // O sesiune expirată cât timp aplicația era închisă nu se mai înregistrează.
        if (left > 0) {
          endsAt.value = state.endsAt
          remaining.value = left
          running.value = true
          ensureTicker()
          return
        }
      }

      remaining.value = state.remaining > 0 ? state.remaining : durationOf(phase.value)
    } catch {
      /* stare stricată — pornim de la zero */
    }
  }

  restore()
  ensureTicker()

  // Schimbarea duratelor din setări se vede imediat pe un cronometru oprit.
  watch(
    () => [settings.preferences.focusMinutes, settings.preferences.shortBreakMinutes, settings.preferences.longBreakMinutes],
    () => {
      if (!running.value) remaining.value = total.value
    }
  )

  return {
    phase,
    running,
    round,
    remaining,
    total,
    progress,
    now,
    taskId,
    taskTitle,
    entries,
    isFocus,
    isIdle,
    start,
    pause,
    toggle,
    reset,
    skip,
    setPhase,
    attach,
    focusOn,
    logManual,
    fetchEntries,
    requestNotifications
  }
})
