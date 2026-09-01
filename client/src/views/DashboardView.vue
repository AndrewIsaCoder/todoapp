<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AgendaTask from '@/components/AgendaTask.vue'
import AppShell from '@/components/AppShell.vue'
import BarChart from '@/components/BarChart.vue'
import StatTile from '@/components/StatTile.vue'
import { formatDayName, formatDuration, greeting, todayIso } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useTimerStore } from '@/stores/timer'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'
import type { Task } from '@/types'

const auth = useAuthStore()
const settings = useSettingsStore()
const timer = useTimerStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()
const router = useRouter()

onMounted(() => workspace.fetchOverview())

const firstName = computed(() => auth.user?.name?.split(' ')[0] ?? '')
const counts = computed(() => workspace.overview?.counts)
const focus = computed(() => workspace.overview?.focus)

/** Sarcinile care merită atenție acum: întârzierile, apoi ce e scadent azi. */
const focusList = computed<Task[]>(() => {
  const plan = workspace.overview?.agenda
  if (!plan) return []
  return [...plan.overdue, ...plan.today, ...plan.unscheduled].slice(0, 7)
})

const goal = computed(() => {
  const done = counts.value?.completedToday ?? 0
  const target = settings.preferences.dailyGoal
  return { done, target, percent: Math.min(100, Math.round((done / target) * 100)) }
})

const chart = computed(() =>
  (workspace.overview?.series ?? []).map((day, index, list) => ({
    label: day.date.slice(8),
    caption: day.date,
    value: day.completed,
    highlight: index === list.length - 1
  }))
)

async function toggle(task: Task) {
  try {
    await workspace.toggleTask(task)
  } catch {
    ui.error('Sarcina nu a putut fi actualizată')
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
          <p class="eyebrow">{{ greeting() }}, {{ firstName }}</p>
          <h1 class="page-title">Panoul tău</h1>
          <p class="page-sub">{{ formatDayName(todayIso()) }}</p>
        </div>

        <div class="head-actions">
          <span v-if="workspace.overview?.streak" class="streak" :title="'Zile la rând cu cel puțin o sarcină finalizată'">
            🔥 {{ workspace.overview.streak }}
            {{ workspace.overview.streak === 1 ? 'zi la rând' : 'zile la rând' }}
          </span>
          <RouterLink class="btn btn--primary" to="/focus">Pornește o sesiune</RouterLink>
        </div>
      </header>

      <p v-if="workspace.loading && !workspace.overview" class="muted">Se încarcă…</p>

      <template v-else-if="workspace.overview">
        <ul class="tiles">
          <li>
            <StatTile
              label="De făcut azi"
              :value="counts?.dueToday ?? 0"
              :hint="`${counts?.open ?? 0} deschise în total`"
              to="/azi"
            />
          </li>
          <li>
            <StatTile
              label="Întârziate"
              :value="counts?.overdue ?? 0"
              :tone="counts?.overdue ? 'danger' : 'plain'"
              :hint="counts?.overdue ? 'Merită mutate sau bifate' : 'Nimic restant'"
              to="/azi"
            />
          </li>
          <li>
            <StatTile
              label="Finalizate azi"
              :value="goal.done"
              :tone="goal.done >= goal.target ? 'ok' : 'plain'"
              :hint="`Obiectiv zilnic: ${goal.target}`"
            >
              <div class="goal">
                <span class="goal__fill" :style="{ width: `${goal.percent}%` }" />
              </div>
            </StatTile>
          </li>
          <li>
            <StatTile
              label="Timp de concentrare"
              :value="formatDuration(focus?.todaySeconds ?? 0)"
              :hint="`${formatDuration(focus?.weekSeconds ?? 0)} în ultimele 7 zile`"
              to="/focus"
            />
          </li>
        </ul>

        <div class="columns">
          <section class="section">
            <div class="section__head">
              <h2 class="section__title">Ce urmează</h2>
              <RouterLink class="btn btn--ghost" to="/azi">Vezi agenda</RouterLink>
            </div>

            <div v-if="focusList.length" class="tile list">
              <AgendaTask
                v-for="task in focusList"
                :key="task.id"
                :task="task"
                show-project
                @toggle="toggle"
                @open="open"
              />
            </div>

            <p v-else class="empty-note">
              Nimic urgent. Bună ocazie să planifici săptămâna viitoare.
            </p>

            <div v-if="workspace.overview.agenda.completedToday.length" class="done">
              <p class="eyebrow">Bifate azi</p>
              <ul class="done__list">
                <li v-for="task in workspace.overview.agenda.completedToday" :key="task.id">
                  {{ task.title }}
                </li>
              </ul>
            </div>
          </section>

          <aside class="side">
            <section class="tile">
              <p class="eyebrow">Ultimele 14 zile</p>
              <BarChart :data="chart" unit="sarcini" :height="110" />
              <p class="side__note">
                {{ workspace.overview.series.reduce((sum, day) => sum + day.completed, 0) }} sarcini
                finalizate în total
              </p>
            </section>

            <section class="tile">
              <p class="eyebrow">Sesiunea curentă</p>
              <p class="side__timer numeric">{{ timer.running ? 'în desfășurare' : 'oprită' }}</p>
              <p class="side__note">
                {{ timer.taskTitle ?? 'Fără sarcină aleasă' }} · runda {{ timer.round }}
              </p>
              <button class="btn btn--outline btn--block" type="button" @click="router.push('/focus')">
                Deschide ceasul
              </button>
            </section>

            <section class="tile">
              <p class="eyebrow">Proiecte</p>
              <ul class="projects">
                <li v-for="project in workspace.overview.projects" :key="project.id">
                  <RouterLink class="projects__item" :to="`/proiecte/${project.id}`">
                    <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
                    <span class="projects__name">{{ project.name }}</span>
                    <span class="projects__count numeric">{{ project.open }}</span>
                  </RouterLink>
                </li>
                <li v-if="!workspace.overview.projects.length" class="muted">Niciun proiect activ.</li>
              </ul>
            </section>
          </aside>
        </div>
      </template>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.head-actions {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.streak {
  padding: 4px 10px;
  background: var(--surface-soft);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
}

.goal {
  height: 4px;
  margin-top: var(--step);
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.goal__fill {
  display: block;
  height: 100%;
  background: var(--ok);
  transition: width 0.3s var(--ease);
}

.columns {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  gap: calc(var(--step) * 3);
  align-items: start;
}

.list {
  padding: 6px;
}

.done {
  margin-top: calc(var(--step) * 2);
}

.done__list {
  list-style: none;
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  color: var(--text-faint);
  font-size: 13px;
}

.done__list li {
  text-decoration: line-through;
}

.side {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
  margin-top: calc(var(--step) * 4);
}

.side__note {
  margin-top: 6px;
  color: var(--text-faint);
  font-size: 12px;
}

.side__timer {
  margin-top: 4px;
  font-size: 18px;
  font-weight: 600;
}

.side .btn {
  margin-top: var(--step);
}

.projects {
  list-style: none;
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.projects__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 5px 6px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  color: var(--text-soft);
}

.projects__item:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.projects__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.projects__count {
  color: var(--text-faint);
  font-size: 11px;
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .columns {
    grid-template-columns: 1fr;
  }

  .side {
    margin-top: 0;
  }
}
</style>
