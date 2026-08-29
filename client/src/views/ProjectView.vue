<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '@/components/AppShell.vue'
import AppAvatar from '@/components/AppAvatar.vue'
import TaskComposer from '@/components/TaskComposer.vue'
import TaskToolbar from '@/components/TaskToolbar.vue'
import TaskList from '@/components/TaskList.vue'
import TaskDetailPanel from '@/components/TaskDetailPanel.vue'
import ProjectPanel from '@/components/ProjectPanel.vue'
import { ApiError } from '@/lib/api'
import { useShortcuts } from '@/lib/shortcuts'
import { useProjectsStore } from '@/stores/projects'
import { useRealtimeStore } from '@/stores/realtime'
import { useTasksStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import type { Task } from '@/types'

const route = useRoute()
const router = useRouter()
const projects = useProjectsStore()
const tasks = useTasksStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const composer = ref<InstanceType<typeof TaskComposer> | null>(null)
const toolbar = ref<InstanceType<typeof TaskToolbar> | null>(null)
const loadError = ref('')
const showProjectPanel = ref(false)

const projectId = computed(() => String(route.params.projectId))
const project = computed(() => projects.current)

async function loadProject(id: string) {
  loadError.value = ''
  tasks.reset()

  try {
    await projects.open(id)
    await tasks.load(id)
    realtime.subscribe(id)
  } catch (error) {
    loadError.value =
      error instanceof ApiError ? error.message : 'Proiectul nu a putut fi încărcat'
  }
}

onMounted(() => loadProject(projectId.value))
watch(projectId, (id) => id && loadProject(id))
onUnmounted(() => realtime.unsubscribe())

// Contoarele din bara laterală urmează sarcinile încărcate în proiectul deschis.
watch(
  () => tasks.stats,
  (stats) => {
    if (tasks.projectId) {
      projects.syncCounts(tasks.projectId, { taskCount: stats.total, openTaskCount: stats.open })
    }
  },
  { deep: true }
)

/**
 * Eticheta de stare: „Live" când modificările vin prin WebSocket, „Sincronizat"
 * când serverul nu acceptă WebSocket și cerem periodic modificările.
 */
const liveLabel = computed(() => {
  if (realtime.status === 'online') return 'Live'
  if (realtime.status === 'polling') return 'Sincronizat'
  return 'Offline'
})

const liveHint = computed(() => {
  if (realtime.status === 'online') return 'Modificările colegilor apar instant'
  if (realtime.status === 'polling') return 'Modificările colegilor apar în câteva secunde'
  return 'Reconectare…'
})

/** Membrii conectați chiar acum, pentru inelul verde de pe avatar. */
const onlineIds = computed(() => new Set(realtime.presence.map((user) => user.id)))

async function toggle(task: Task) {
  try {
    await tasks.toggle(task)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Modificarea nu a fost salvată')
  }
}

async function rename(task: Task, title: string) {
  try {
    await tasks.update(task.id, { title })
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Redenumirea nu a fost salvată')
  }
}

async function remove(task: Task) {
  try {
    await tasks.remove(task.id)
    ui.notify(`„${task.title}” a fost ștearsă`)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Sarcina nu a putut fi ștearsă')
  }
}

function open(task: Task) {
  router.push({ query: { ...route.query, task: task.id } })
}

/** Sarcina deschisă în panoul lateral vine din query string, ca să fie link-abilă. */
const openTaskId = computed(() => (typeof route.query.task === 'string' ? route.query.task : null))

useShortcuts({
  onPalette: () => ui.toggleCommandPalette(),
  onNewTask: () => composer.value?.focus(),
  onSearch: () => toolbar.value?.focusSearch(),
  onEscape: () => {
    if (ui.sidebarOpen) ui.toggleSidebar(false)
  }
})

function closePanel() {
  const query = { ...route.query }
  delete query.task
  router.replace({ query })
}
</script>

<template>
  <AppShell>
    <div class="page">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Proiecte
      </button>

      <p v-if="loadError" class="state state--error">{{ loadError }}</p>

      <template v-else-if="project">
        <header class="head">
          <div class="head__row">
            <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
            <h1 class="head__title">{{ project.name }}</h1>

            <div class="head__people">
              <AppAvatar
                v-for="member in projects.members.slice(0, 4)"
                :key="member.id"
                class="head__avatar"
                :class="{ 'head__avatar--online': onlineIds.has(member.id) }"
                :name="member.name"
                :hue="member.avatarHue"
                :size="24"
                :title="onlineIds.has(member.id) ? `${member.name} · activ acum` : member.name"
              />
              <span v-if="projects.members.length > 4" class="head__more">
                +{{ projects.members.length - 4 }}
              </span>

              <button
                type="button"
                class="settings"
                title="Membri, activitate și setări"
                @click="showProjectPanel = true"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="3" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" />
                  <circle cx="13" cy="8" r="1.3" />
                </svg>
                <span class="sr-only">Deschide setările proiectului</span>
              </button>

              <span
                class="live"
                :class="`live--${realtime.status}`"
                :title="liveHint"
              >
                <span class="live__dot" />
                {{ liveLabel }}
              </span>
            </div>
          </div>

          <div class="head__stats">
            <span>{{ tasks.stats.open }} deschise</span>
            <span>{{ tasks.stats.done }} finalizate</span>
            <span v-if="tasks.stats.overdue" class="head__overdue">
              {{ tasks.stats.overdue }} întârziate
            </span>
            <span class="head__progress">{{ tasks.stats.progress }}%</span>
          </div>

          <div class="bar">
            <span
              class="bar__fill"
              :style="{
                width: `${tasks.stats.progress}%`,
                background: `var(--color-${project.color})`
              }"
            />
          </div>
        </header>

        <TaskComposer v-if="projects.canEdit" ref="composer" class="composer" />
        <p v-else class="readonly">Ai doar drept de vizualizare în acest proiect.</p>

        <TaskToolbar ref="toolbar" class="toolbar" />

        <p v-if="tasks.loading" class="state">Se încarcă sarcinile…</p>

        <p v-else-if="!tasks.visible.length" class="state state--empty">
          {{
            tasks.tasks.length === 0
              ? 'Niciun task în acest proiect. Adaugă primul mai sus.'
              : 'Niciun task nu corespunde filtrelor alese.'
          }}
        </p>

        <TaskList
          v-else
          :can-edit="projects.canEdit"
          :selected-id="openTaskId"
          @toggle="toggle"
          @remove="remove"
          @rename="rename"
          @open="open"
        />
      </template>

      <p v-else class="state">Se încarcă proiectul…</p>
    </div>

    <Transition name="fade">
      <TaskDetailPanel v-if="openTaskId" :task-id="openTaskId" @close="closePanel" />
    </Transition>

    <Transition name="fade">
      <ProjectPanel v-if="showProjectPanel" @close="showProjectPanel = false" />
    </Transition>
  </AppShell>
</template>

<style scoped>
.page {
  max-width: 780px;
  margin: 0 auto;
  padding: calc(var(--step) * 7) calc(var(--step) * 4) calc(var(--step) * 12);
}

.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.head {
  margin-bottom: calc(var(--step) * 3);
}

.head__row {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.head__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.head__people {
  display: flex;
  align-items: center;
}

.head__avatar {
  margin-left: -6px;
  box-shadow: 0 0 0 2px var(--bg);
}

.head__more {
  margin-left: 4px;
  color: var(--text-faint);
  font-size: 11px;
}

.head__avatar--online {
  box-shadow: 0 0 0 2px var(--bg), 0 0 0 3.5px var(--ok);
}

.settings {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-left: 6px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  transition: all 0.18s var(--ease);
}

.settings svg {
  width: 14px;
  height: 14px;
  fill: currentColor;
}

.settings:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.live {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: var(--step);
  color: var(--text-faint);
  font-size: 11px;
}

.live__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-faint);
}

.live--online .live__dot {
  background: var(--ok);
}

.live--polling .live__dot {
  background: var(--ok);
  opacity: 0.65;
}

.live--offline .live__dot,
.live--connecting .live__dot {
  background: var(--warn);
  animation: pulse 1.4s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.35;
  }
}

.head__stats {
  display: flex;
  gap: var(--step);
  margin-top: 4px;
  color: var(--text-faint);
  font-size: 13px;
}

.head__stats span + span::before {
  content: '·';
  margin-right: var(--step);
}

.head__overdue {
  color: var(--danger);
}

.head__progress {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.bar {
  height: 3px;
  margin-top: var(--step);
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.bar__fill {
  display: block;
  height: 100%;
  transition: width 0.3s var(--ease);
}

.composer {
  margin-bottom: calc(var(--step) * 3);
}

.readonly {
  margin-bottom: calc(var(--step) * 2);
  padding: var(--step) calc(var(--step) * 1.5);
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 13px;
}

.toolbar {
  margin-bottom: calc(var(--step) * 2);
}


.state {
  padding: calc(var(--step) * 2);
  color: var(--text-faint);
  font-size: 14px;
}

.state--empty {
  padding: calc(var(--step) * 5) calc(var(--step) * 2);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  text-align: center;
  font-size: 13px;
}

.state--error {
  color: var(--danger);
}


@media (max-width: 900px) {
  .page {
    padding: calc(var(--step) * 3) calc(var(--step) * 2.5) calc(var(--step) * 10);
  }

  .drawer-toggle {
    display: inline-flex;
  }
}
</style>
