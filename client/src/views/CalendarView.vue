<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AgendaTask from '@/components/AgendaTask.vue'
import AppShell from '@/components/AppShell.vue'
import {
  addDays,
  formatDayName,
  formatMonth,
  monthGrid,
  todayIso,
  toIsoDate,
  WEEKDAYS_MONDAY,
  WEEKDAYS_SUNDAY
} from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'
import type { Task } from '@/types'

/** Calendarul termenelor din toate proiectele, lună cu lună. */
const settings = useSettingsStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()
const router = useRouter()

const cursor = ref(new Date())
const selected = ref(todayIso())

const weekdays = computed(() =>
  settings.preferences.weekStart === 'sunday' ? WEEKDAYS_SUNDAY : WEEKDAYS_MONDAY
)

const days = computed(() =>
  monthGrid(cursor.value.getFullYear(), cursor.value.getMonth(), settings.preferences.weekStart)
)

/** Sarcinile grupate pe zi, ca fiecare celulă să nu filtreze din nou lista. */
const byDay = computed(() => {
  const map = new Map<string, Task[]>()
  for (const task of workspace.calendarTasks) {
    if (!task.dueDate) continue
    map.set(task.dueDate, [...(map.get(task.dueDate) ?? []), task])
  }
  return map
})

const selectedTasks = computed(() => byDay.value.get(selected.value) ?? [])

const monthLabel = computed(() => formatMonth(cursor.value))

async function load() {
  const first = new Date(cursor.value.getFullYear(), cursor.value.getMonth(), 1)
  const last = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + 1, 0)

  // Cerem și zilele vecine afișate în grilă, ca celulele de la margini să nu fie goale.
  await workspace.fetchCalendar(
    toIsoDate(new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7)),
    toIsoDate(new Date(last.getFullYear(), last.getMonth(), last.getDate() + 7))
  )
}

onMounted(load)
watch(cursor, load)

function shiftMonth(offset: number) {
  cursor.value = new Date(cursor.value.getFullYear(), cursor.value.getMonth() + offset, 1)
}

function goToday() {
  cursor.value = new Date()
  selected.value = todayIso()
}

async function toggle(task: Task) {
  try {
    await workspace.toggleTask(task)
    await load()
  } catch {
    ui.error('Sarcina nu a putut fi actualizată')
  }
}

/** Mută termenul sarcinii selectate pe altă zi. */
async function moveTo(task: Task, isoDate: string) {
  try {
    await workspace.reschedule(task, isoDate)
    await load()
    ui.success(`Termen mutat pe ${formatDayName(isoDate)}`)
  } catch {
    ui.error('Termenul nu a putut fi mutat')
  }
}

const open = (task: Task) =>
  router.push({ path: `/proiecte/${task.projectId}`, query: { task: task.id } })
</script>

<template>
  <AppShell>
    <div class="page page--wide">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="page-head">
        <div>
          <p class="eyebrow">Termene</p>
          <h1 class="page-title">{{ monthLabel }}</h1>
          <p class="page-sub">{{ workspace.calendarTasks.length }} sarcini cu termen în interval</p>
        </div>

        <div class="nav">
          <button type="button" class="btn btn--outline" @click="shiftMonth(-1)" title="Luna anterioară">‹</button>
          <button type="button" class="btn btn--outline" @click="goToday">Azi</button>
          <button type="button" class="btn btn--outline" @click="shiftMonth(1)" title="Luna următoare">›</button>
        </div>
      </header>

      <div class="layout">
        <div class="calendar">
          <div class="calendar__weekdays">
            <span v-for="day in weekdays" :key="day">{{ day }}</span>
          </div>

          <div class="calendar__grid">
            <button
              v-for="cell in days"
              :key="cell.iso"
              type="button"
              class="cell"
              :class="{
                'cell--muted': !cell.inMonth,
                'cell--today': cell.isToday,
                'cell--weekend': cell.isWeekend,
                'cell--selected': cell.iso === selected
              }"
              @click="selected = cell.iso"
            >
              <span class="cell__day numeric">{{ cell.day }}</span>

              <span class="cell__tasks">
                <span
                  v-for="task in (byDay.get(cell.iso) ?? []).slice(0, 3)"
                  :key="task.id"
                  class="cell__task"
                  :class="{ 'cell__task--done': task.completed }"
                  :style="{ background: `var(--color-${task.projectColor ?? 'slate'})` }"
                  :title="task.title"
                />
              </span>

              <span v-if="(byDay.get(cell.iso) ?? []).length > 3" class="cell__more numeric">
                +{{ (byDay.get(cell.iso) ?? []).length - 3 }}
              </span>
            </button>
          </div>
        </div>

        <aside class="day tile">
          <p class="eyebrow">{{ formatDayName(selected) }}</p>

          <div v-if="selectedTasks.length" class="day__list">
            <AgendaTask
              v-for="task in selectedTasks"
              :key="task.id"
              :task="task"
              show-project
              compact
              @toggle="toggle"
              @open="open"
            />
          </div>

          <p v-else class="day__empty">Nicio sarcină cu termen în această zi.</p>

          <div v-if="selectedTasks.length" class="day__actions">
            <p class="eyebrow">Mută tot pe</p>
            <div class="day__buttons">
              <button
                type="button"
                class="btn btn--outline"
                @click="selectedTasks.forEach((task) => moveTo(task, todayIso()))"
              >
                Azi
              </button>
              <button
                type="button"
                class="btn btn--outline"
                @click="selectedTasks.forEach((task) => moveTo(task, addDays(selected, 7)))"
              >
                Peste o săptămână
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.nav {
  display: flex;
  gap: 4px;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: calc(var(--step) * 3);
  align-items: start;
}

.calendar__weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  margin-bottom: 6px;
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  text-align: center;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.calendar__grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
}

.cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 84px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  text-align: left;
  transition: border-color 0.18s var(--ease), background-color 0.18s var(--ease);
}

.cell:hover {
  border-color: var(--border-strong);
}

.cell--muted {
  background: transparent;
  color: var(--text-faint);
}

.cell--weekend:not(.cell--muted) {
  background: var(--surface-soft);
}

.cell--today {
  border-color: var(--accent);
}

.cell--selected {
  box-shadow: 0 0 0 2px var(--accent);
}

.cell__day {
  font-size: 12px;
  font-weight: 500;
}

.cell--today .cell__day {
  color: var(--accent);
  font-weight: 600;
}

.cell__tasks {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.cell__task {
  width: 100%;
  height: 4px;
  border-radius: 999px;
}

.cell__task--done {
  opacity: 0.35;
}

.cell__more {
  color: var(--text-faint);
  font-size: 10px;
}

.day {
  position: sticky;
  top: calc(var(--step) * 3);
}

.day__list {
  margin: var(--step) -6px 0;
}

.day__empty {
  margin-top: var(--step);
  color: var(--text-faint);
  font-size: 13px;
}

.day__actions {
  margin-top: calc(var(--step) * 2);
  padding-top: var(--step);
  border-top: 1px solid var(--border);
}

.day__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .layout {
    grid-template-columns: 1fr;
  }

  .cell {
    min-height: 62px;
  }

  .day {
    position: static;
  }
}
</style>
