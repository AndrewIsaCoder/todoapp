<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppShell from '@/components/AppShell.vue'
import BarChart from '@/components/BarChart.vue'
import StatTile from '@/components/StatTile.vue'
import { formatDuration, PRIORITY_LABELS } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'
import type { Priority } from '@/types'

/** Cât s-a lucrat: sarcini finalizate, timp de concentrare și distribuția pe proiecte. */
const settings = useSettingsStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const range = ref(30)
const ranges = [
  { value: 7, label: '7 zile' },
  { value: 30, label: '30 de zile' },
  { value: 90, label: '90 de zile' }
]

onMounted(async () => {
  await Promise.all([workspace.fetchStats(range.value), workspace.fetchOverview()])
})

watch(range, (days) => workspace.fetchStats(days))

const completedChart = computed(() =>
  workspace.series.map((day, index, list) => ({
    label: index % Math.ceil(list.length / 10) === 0 ? day.date.slice(8) : '',
    caption: day.date,
    value: day.completed,
    highlight: index === list.length - 1
  }))
)

const focusChart = computed(() =>
  workspace.series.map((day, index, list) => ({
    label: index % Math.ceil(list.length / 10) === 0 ? day.date.slice(8) : '',
    caption: day.date,
    value: Math.round(day.focusSeconds / 60),
    highlight: index === list.length - 1
  }))
)

const average = computed(() => {
  if (!workspace.series.length) return 0
  return Math.round((workspace.seriesTotals.completed / workspace.series.length) * 10) / 10
})

const bestDay = computed(() =>
  workspace.series.reduce(
    (best, day) => (day.completed > (best?.completed ?? 0) ? day : best),
    workspace.series[0]
  )
)

/** Proporția sarcinilor deschise pe priorități, ca bare orizontale. */
const priorities = computed(() => {
  const source = workspace.overview?.priorities
  if (!source) return []

  const total = Object.values(source).reduce((sum, count) => sum + count, 0) || 1
  return (Object.keys(source) as Priority[]).map((priority) => ({
    priority,
    label: PRIORITY_LABELS[priority],
    count: source[priority],
    percent: Math.round((source[priority] / total) * 100)
  }))
})

const projects = computed(() => workspace.overview?.projects ?? [])

const weeklyGoal = computed(() => {
  const target = settings.preferences.weeklyFocusGoal * 60
  const done = workspace.series.slice(-7).reduce((sum, day) => sum + day.focusSeconds, 0)
  return { done, target, percent: Math.min(100, Math.round((done / target) * 100)) }
})
</script>

<template>
  <AppShell>
    <div class="page page--wide">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="page-head">
        <div>
          <p class="eyebrow">Rapoarte</p>
          <h1 class="page-title">Statistici</h1>
          <p class="page-sub">Cum arată ritmul tău de lucru</p>
        </div>

        <div class="segmented">
          <button
            v-for="option in ranges"
            :key="option.value"
            type="button"
            class="segmented__item"
            :class="{ 'segmented__item--active': range === option.value }"
            @click="range = option.value"
          >
            {{ option.label }}
          </button>
        </div>
      </header>

      <ul class="tiles">
        <li>
          <StatTile
            label="Sarcini finalizate"
            :value="workspace.seriesTotals.completed"
            :hint="`${average} pe zi în medie`"
          />
        </li>
        <li>
          <StatTile
            label="Timp de concentrare"
            :value="formatDuration(workspace.seriesTotals.focusSeconds)"
            :hint="`${workspace.seriesTotals.sessions} sesiuni`"
          />
        </li>
        <li>
          <StatTile
            label="Serie curentă"
            :value="workspace.streak"
            tone="accent"
            :hint="workspace.streak === 1 ? 'zi la rând' : 'zile la rând'"
          />
        </li>
        <li>
          <StatTile
            label="Cea mai bună zi"
            :value="bestDay?.completed ?? 0"
            :hint="bestDay?.date ?? '—'"
          />
        </li>
      </ul>

      <section class="section">
        <div class="section__head">
          <h2 class="section__title">Sarcini finalizate</h2>
          <span class="muted">ultimele {{ range }} de zile</span>
        </div>
        <div class="tile">
          <BarChart :data="completedChart" unit="sarcini" :height="140" />
        </div>
      </section>

      <section class="section">
        <div class="section__head">
          <h2 class="section__title">Minute de concentrare</h2>
          <span class="muted">
            obiectiv săptămânal: {{ formatDuration(weeklyGoal.target) }} ({{ weeklyGoal.percent }}%)
          </span>
        </div>
        <div class="tile">
          <BarChart :data="focusChart" unit="minute" :height="140" />
          <div class="goal">
            <span class="goal__fill" :style="{ width: `${weeklyGoal.percent}%` }" />
          </div>
        </div>
      </section>

      <div class="columns">
        <section class="section">
          <div class="section__head">
            <h2 class="section__title">Ce a rămas de făcut</h2>
          </div>
          <div class="tile">
            <div v-for="row in priorities" :key="row.priority" class="split">
              <span class="split__label">{{ row.label }}</span>
              <span class="split__bar">
                <span
                  class="split__fill"
                  :class="`split__fill--${row.priority.toLowerCase()}`"
                  :style="{ width: `${row.percent}%` }"
                />
              </span>
              <span class="split__count numeric">{{ row.count }}</span>
            </div>
            <p v-if="!priorities.length" class="muted">Nimic deschis.</p>
          </div>
        </section>

        <section class="section">
          <div class="section__head">
            <h2 class="section__title">Pe proiecte</h2>
          </div>
          <div class="tile">
            <div v-for="project in projects" :key="project.id" class="split">
              <span class="split__label">
                <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
                {{ project.name }}
              </span>
              <span class="split__bar">
                <span
                  class="split__fill"
                  :style="{
                    width: `${project.total ? ((project.total - project.open) / project.total) * 100 : 0}%`,
                    background: `var(--color-${project.color})`
                  }"
                />
              </span>
              <span class="split__count numeric">{{ formatDuration(project.focusSeconds) }}</span>
            </div>
            <p v-if="!projects.length" class="muted">Niciun proiect activ.</p>
          </div>
        </section>
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: calc(var(--step) * 3);
}

.goal {
  height: 4px;
  margin-top: calc(var(--step) * 2);
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.goal__fill {
  display: block;
  height: 100%;
  background: var(--accent);
}

.split {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 0;
  font-size: 13px;
}

.split + .split {
  border-top: 1px solid var(--border);
}

.split__label {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 120px;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-soft);
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.split__bar {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.split__fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.3s var(--ease);
}

.split__fill--high {
  background: var(--high);
}

.split__fill--medium {
  background: var(--medium);
}

.split__fill--low {
  background: var(--low);
}

.split__count {
  width: 60px;
  flex-shrink: 0;
  color: var(--text-faint);
  font-size: 12px;
  text-align: right;
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }
}
</style>
