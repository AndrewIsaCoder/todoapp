<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AnalogClock from '@/components/AnalogClock.vue'
import AppShell from '@/components/AppShell.vue'
import BarChart from '@/components/BarChart.vue'
import { formatClock, formatDuration, formatRelativeTime } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'
import { PHASE_LABELS, useTimerStore, type Phase } from '@/stores/timer'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'

/**
 * Pagina de concentrare: ceasul pomodoro, sarcina aleasă și istoricul zilei.
 */
const settings = useSettingsStore()
const timer = useTimerStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const manualMinutes = ref(30)

onMounted(async () => {
  await Promise.all([timer.fetchEntries(12), workspace.fetchAgenda()])
})

const phaseButtons = computed(() => [
  { value: 'focus' as Phase, label: PHASE_LABELS.focus, minutes: settings.preferences.focusMinutes },
  { value: 'short' as Phase, label: PHASE_LABELS.short, minutes: settings.preferences.shortBreakMinutes },
  { value: 'long' as Phase, label: PHASE_LABELS.long, minutes: settings.preferences.longBreakMinutes }
])

/** Sarcinile care se pot lega de sesiune: ce e planificat pentru azi. */
const candidates = computed(() => {
  const plan = workspace.agenda
  if (!plan) return []
  return [...plan.today, ...plan.overdue, ...plan.unscheduled].slice(0, 12)
})

const clockNow = computed(() =>
  new Date(timer.now).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })
)

const todaySeconds = computed(() =>
  timer.entries
    .filter((entry) => entry.endedAt.slice(0, 10) === new Date().toISOString().slice(0, 10))
    .reduce((sum, entry) => sum + entry.seconds, 0)
)

const history = computed(() =>
  timer.entries
    .slice(0, 10)
    .map((entry) => ({
      label: '',
      value: Math.round(entry.seconds / 60),
      caption: entry.taskTitle ?? 'Fără sarcină'
    }))
    .reverse()
)

async function addManual() {
  const minutes = Number(manualMinutes.value)
  if (!minutes || minutes < 1) return

  try {
    await timer.logManual(minutes, 'Adăugat manual')
    ui.success(`${minutes} minute adăugate în jurnal`)
  } catch {
    ui.error('Timpul nu a putut fi salvat')
  }
}

async function askNotifications() {
  const granted = await timer.requestNotifications()
  await settings.update({ desktopNotifications: granted })

  if (granted) ui.success('Vei primi o notificare la finalul fiecărei sesiuni')
  else ui.error('Browserul nu a permis notificările')
}
</script>

<template>
  <AppShell>
    <div class="page">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="page-head">
        <div>
          <p class="eyebrow">Concentrare</p>
          <h1 class="page-title">Ceasul de lucru</h1>
          <p class="page-sub">
            Runda {{ timer.round }} · {{ formatDuration(todaySeconds) }} lucrate azi
          </p>
        </div>

        <div class="segmented">
          <button
            v-for="option in phaseButtons"
            :key="option.value"
            type="button"
            class="segmented__item"
            :class="{ 'segmented__item--active': timer.phase === option.value }"
            @click="timer.setPhase(option.value)"
          >
            {{ option.label }} · {{ option.minutes }}m
          </button>
        </div>
      </header>

      <div class="focus">
        <div class="focus__clock">
          <AnalogClock
            :progress="timer.progress"
            :time="formatClock(timer.remaining)"
            :label="PHASE_LABELS[timer.phase]"
            :running="timer.running"
            :clock="clockNow"
          />

          <div class="controls">
            <button class="btn btn--primary controls__main" type="button" @click="timer.toggle()">
              {{ timer.running ? 'Pauză' : timer.remaining === timer.total ? 'Pornește' : 'Continuă' }}
            </button>
            <button class="btn btn--outline" type="button" @click="timer.reset()">Reia</button>
            <button class="btn btn--ghost" type="button" @click="timer.skip()">Sari peste</button>
          </div>

          <p class="hint">
            {{ settings.preferences.roundsBeforeLongBreak }} runde până la pauza lungă ·
            <RouterLink class="link" to="/setari">schimbă duratele</RouterLink>
          </p>
        </div>

        <aside class="focus__side">
          <section class="tile">
            <p class="eyebrow">Sarcina sesiunii</p>

            <p v-if="timer.taskTitle" class="chosen">{{ timer.taskTitle }}</p>
            <p v-else class="muted chosen">Nicio sarcină aleasă — timpul se salvează oricum.</p>

            <div class="chooser">
              <button
                v-for="task in candidates"
                :key="task.id"
                type="button"
                class="chooser__item"
                :class="{ 'chooser__item--active': timer.taskId === task.id }"
                @click="timer.attach(task)"
              >
                <span class="dot" :style="{ background: `var(--color-${task.projectColor ?? 'slate'})` }" />
                <span class="chooser__title">{{ task.title }}</span>
              </button>

              <p v-if="!candidates.length" class="muted">Nimic planificat pentru azi.</p>
            </div>

            <button
              v-if="timer.taskId"
              type="button"
              class="btn btn--ghost btn--block"
              @click="timer.attach(null)"
            >
              Renunță la sarcină
            </button>
          </section>

          <section class="tile">
            <p class="eyebrow">Adaugă timp lucrat</p>
            <form class="manual" @submit.prevent="addManual">
              <input
                v-model.number="manualMinutes"
                class="input manual__input"
                type="number"
                min="1"
                max="480"
                aria-label="Minute"
              />
              <span class="manual__unit">minute</span>
              <button class="btn btn--outline" type="submit">Adaugă</button>
            </form>
            <p class="hint">Pentru munca făcută în afara aplicației.</p>
          </section>

          <section v-if="!settings.preferences.desktopNotifications" class="tile">
            <p class="eyebrow">Notificări</p>
            <p class="hint">
              Primești un semnal când se termină sesiunea, chiar dacă ești în altă filă.
            </p>
            <button class="btn btn--outline btn--block" type="button" @click="askNotifications">
              Activează notificările
            </button>
          </section>
        </aside>
      </div>

      <section class="section">
        <div class="section__head">
          <h2 class="section__title">Sesiuni recente</h2>
          <span class="muted">{{ timer.entries.length }} înregistrate</span>
        </div>

        <div v-if="timer.entries.length" class="tile">
          <BarChart :data="history" unit="minute" :height="90" />

          <ul class="entries">
            <li v-for="entry in timer.entries.slice(0, 8)" :key="entry.id" class="entries__item">
              <span class="entries__time numeric">{{ formatDuration(entry.seconds) }}</span>
              <span class="entries__task">{{ entry.taskTitle ?? 'Fără sarcină' }}</span>
              <span v-if="entry.projectName" class="entries__project">{{ entry.projectName }}</span>
              <span class="entries__when muted">{{ formatRelativeTime(entry.endedAt) }}</span>
            </li>
          </ul>
        </div>

        <p v-else class="empty-note">
          Nicio sesiune încă. Pornește ceasul și prima apare aici.
        </p>
      </section>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.focus {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: calc(var(--step) * 3);
  align-items: start;
}

.focus__clock {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(var(--step) * 2);
  padding: calc(var(--step) * 3);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
}

.controls {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.controls__main {
  min-width: 120px;
  padding: 10px 20px;
}

.hint {
  color: var(--text-faint);
  font-size: 12px;
  text-align: center;
}

.focus__side {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
}

.chosen {
  margin-top: 4px;
  font-size: 14px;
  font-weight: 500;
}

.chooser {
  display: flex;
  flex-direction: column;
  gap: 1px;
  max-height: 210px;
  margin: var(--step) 0;
  overflow-y: auto;
}

.chooser__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 5px 6px;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 13px;
  text-align: left;
}

.chooser__item:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.chooser__item--active {
  background: var(--surface-soft);
  color: var(--text);
  font-weight: 500;
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.chooser__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.manual {
  display: flex;
  align-items: center;
  gap: var(--step);
  margin: var(--step) 0 6px;
}

.manual__input {
  width: 84px;
}

.manual__unit {
  flex: 1;
  color: var(--text-soft);
  font-size: 13px;
}

.entries {
  list-style: none;
  margin-top: calc(var(--step) * 2);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.entries__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 5px 4px;
  border-top: 1px solid var(--border);
  font-size: 13px;
}

.entries__time {
  width: 68px;
  flex-shrink: 0;
  font-weight: 500;
}

.entries__task {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entries__project {
  color: var(--text-faint);
  font-size: 12px;
}

.entries__when {
  width: 92px;
  flex-shrink: 0;
  font-size: 12px;
  text-align: right;
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .focus {
    grid-template-columns: 1fr;
  }

  .entries__project {
    display: none;
  }
}
</style>
