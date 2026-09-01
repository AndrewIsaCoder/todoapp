<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AgendaTask from '@/components/AgendaTask.vue'
import AppShell from '@/components/AppShell.vue'
import { formatDayName, todayIso } from '@/lib/format'
import { useProjectsStore } from '@/stores/projects'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'
import { api } from '@/lib/api'
import type { Task } from '@/types'

/**
 * Agenda zilei, adunată din toate proiectele.
 * Aici se lucrează pe termene, nu pe ordinea manuală din proiect.
 */
const projects = useProjectsStore()
const settings = useSettingsStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()
const router = useRouter()

const draft = ref('')
const draftProject = ref('')
const adding = ref(false)

onMounted(async () => {
  await workspace.fetchAgenda()
  if (!projects.loaded) await projects.fetchAll()
  draftProject.value = projects.active[0]?.id ?? ''
})

const groups = computed(() => workspace.agendaGroups)
const plan = computed(() => workspace.agenda)

async function toggle(task: Task) {
  try {
    await workspace.toggleTask(task)
  } catch {
    ui.error('Sarcina nu a putut fi actualizată')
  }
}

const open = (task: Task) =>
  router.push({ path: `/proiecte/${task.projectId}`, query: { task: task.id } })

/** Mută toate restanțele pe ziua de azi, ca lista să redevină realistă. */
async function pullOverdueToToday() {
  const late = plan.value?.overdue ?? []
  if (!late.length) return

  try {
    await Promise.all(late.map((task) => workspace.reschedule(task, todayIso())))
    ui.success(`${late.length} ${late.length === 1 ? 'sarcină mutată' : 'sarcini mutate'} pe azi`)
  } catch {
    ui.error('Termenele nu au putut fi mutate')
  }
}

/** Adaugă rapid o sarcină cu termen azi, fără să deschizi proiectul. */
async function quickAdd() {
  const title = draft.value.trim()
  if (!title || !draftProject.value) return

  adding.value = true
  try {
    await api.post(`/api/projects/${draftProject.value}/tasks`, {
      title,
      dueDate: todayIso(),
      priority: settings.preferences.defaultPriority
    })
    draft.value = ''
    await workspace.fetchAgenda()
  } catch {
    ui.error('Sarcina nu a putut fi adăugată')
  } finally {
    adding.value = false
  }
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
          <p class="eyebrow">Agenda</p>
          <h1 class="page-title">Azi</h1>
          <p class="page-sub">
            {{ formatDayName(todayIso()) }} ·
            {{ workspace.totalPlanned }}
            {{ workspace.totalPlanned === 1 ? 'sarcină planificată' : 'sarcini planificate' }}
          </p>
        </div>

        <button
          v-if="plan?.overdue.length"
          type="button"
          class="btn btn--outline"
          @click="pullOverdueToToday"
        >
          Mută restanțele pe azi
        </button>
      </header>

      <form class="quick" @submit.prevent="quickAdd">
        <input
          v-model="draft"
          class="input quick__input"
          placeholder="Adaugă o sarcină pentru azi…"
          maxlength="200"
        />
        <select v-model="draftProject" class="input quick__project" aria-label="Proiect">
          <option v-for="project in projects.active" :key="project.id" :value="project.id">
            {{ project.name }}
          </option>
        </select>
        <button class="btn btn--primary" type="submit" :disabled="!draft.trim() || !draftProject || adding">
          Adaugă
        </button>
      </form>

      <p v-if="workspace.loading && !plan" class="muted">Se încarcă…</p>

      <template v-else>
        <section v-for="group in groups" :key="group.key" class="section">
          <div class="section__head">
            <h2 class="section__title" :class="{ 'section__title--late': group.tone === 'danger' }">
              {{ group.title }}
            </h2>
            <span class="muted numeric">{{ group.tasks.length }}</span>
          </div>

          <div class="tile list">
            <AgendaTask
              v-for="task in group.tasks"
              :key="task.id"
              :task="task"
              show-project
              @toggle="toggle"
              @open="open"
            />
          </div>
        </section>

        <p v-if="!groups.length" class="empty-note">
          Nicio sarcină planificată. Adaugă una mai sus sau deschide un proiect.
        </p>

        <section v-if="plan?.completedToday.length" class="section">
          <div class="section__head">
            <h2 class="section__title">Finalizate azi</h2>
            <span class="muted numeric">{{ plan.completedToday.length }}</span>
          </div>

          <div class="tile list list--done">
            <AgendaTask
              v-for="task in plan.completedToday"
              :key="task.id"
              :task="task"
              show-project
              compact
              @toggle="toggle"
              @open="open"
            />
          </div>
        </section>
      </template>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.quick {
  display: flex;
  gap: var(--step);
}

.quick__input {
  flex: 1;
}

.quick__project {
  width: 170px;
  flex-shrink: 0;
}

.list {
  padding: 6px;
}

.list--done {
  opacity: 0.75;
}

.section__title--late {
  color: var(--danger);
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .quick {
    flex-wrap: wrap;
  }

  .quick__project {
    width: auto;
    flex: 1;
  }
}
</style>
