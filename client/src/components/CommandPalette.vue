<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useSettingsStore } from '@/stores/settings'
import { useTasksStore } from '@/stores/tasks'
import { useTimerStore } from '@/stores/timer'
import { useUiStore } from '@/stores/ui'

interface Command {
  id: string
  label: string
  hint?: string
  group: string
  run: () => void
}

const router = useRouter()
const auth = useAuthStore()
const projects = useProjectsStore()
const settings = useSettingsStore()
const tasks = useTasksStore()
const timer = useTimerStore()
const ui = useUiStore()

const query = ref('')
const activeIndex = ref(0)
const input = ref<HTMLInputElement | null>(null)

const commands = computed<Command[]>(() => {
  const list: Command[] = []

  for (const project of projects.active) {
    list.push({
      id: `project-${project.id}`,
      label: project.name,
      hint: `${project.openTaskCount} deschise`,
      group: 'Proiecte',
      run: () => router.push(`/proiecte/${project.id}`)
    })
  }

  for (const task of tasks.tasks.slice(0, 40)) {
    list.push({
      id: `task-${task.id}`,
      label: task.title,
      hint: task.completed ? 'finalizată' : 'sarcină',
      group: 'Sarcini',
      run: () =>
        router.push({
          path: `/proiecte/${task.projectId}`,
          query: { task: task.id }
        })
    })
  }

  list.push(
    {
      id: 'filter-active',
      label: 'Arată doar sarcinile active',
      group: 'Filtre',
      run: () => (tasks.filters.status = 'active')
    },
    {
      id: 'filter-completed',
      label: 'Arată doar sarcinile finalizate',
      group: 'Filtre',
      run: () => (tasks.filters.status = 'completed')
    },
    {
      id: 'filter-reset',
      label: 'Șterge toate filtrele',
      group: 'Filtre',
      run: () => tasks.resetFilters()
    },
    {
      id: 'go-dashboard',
      label: 'Deschide panoul',
      group: 'Navigare',
      run: () => router.push('/panou')
    },
    {
      id: 'go-today',
      label: 'Deschide agenda de azi',
      group: 'Navigare',
      run: () => router.push('/azi')
    },
    {
      id: 'go-calendar',
      label: 'Deschide calendarul',
      group: 'Navigare',
      run: () => router.push('/calendar')
    },
    {
      id: 'go-focus',
      label: 'Deschide ceasul de concentrare',
      group: 'Navigare',
      run: () => router.push('/focus')
    },
    {
      id: 'go-stats',
      label: 'Deschide statisticile',
      group: 'Navigare',
      run: () => router.push('/statistici')
    },
    {
      id: 'go-projects',
      label: 'Mergi la lista de proiecte',
      group: 'Navigare',
      run: () => router.push('/proiecte')
    },
    {
      id: 'timer-toggle',
      label: timer.running ? 'Pune cronometrul pe pauză' : 'Pornește cronometrul',
      hint: 'sesiune de concentrare',
      group: 'Cronometru',
      run: () => timer.toggle()
    },
    {
      id: 'timer-reset',
      label: 'Reia sesiunea de la început',
      group: 'Cronometru',
      run: () => timer.reset()
    },
    ...(auth.user?.isAdmin
      ? [
          {
            id: 'go-admin',
            label: 'Deschide panoul de administrare',
            group: 'Navigare',
            run: () => router.push('/admin')
          },
          {
            id: 'go-admin-users',
            label: 'Vezi toți utilizatorii',
            group: 'Navigare',
            run: () => router.push({ path: '/admin', query: { tab: 'users' } })
          }
        ]
      : []),
    {
      id: 'go-profile',
      label: 'Profilul meu',
      group: 'Cont',
      run: () => router.push('/profil')
    },
    {
      id: 'go-settings',
      label: 'Setări',
      group: 'Cont',
      run: () => router.push('/setari')
    },
    {
      id: 'toggle-theme',
      label: settings.isDark ? 'Treci pe tema deschisă' : 'Treci pe tema închisă',
      group: 'Cont',
      run: () => settings.toggleTheme()
    },
    {
      id: 'logout',
      label: 'Ieși din cont',
      group: 'Cont',
      run: async () => {
        await auth.logout()
        router.push('/autentificare')
      }
    }
  )

  return list
})

const results = computed(() => {
  const term = query.value.trim().toLowerCase()
  const matched = term
    ? commands.value.filter((command) => command.label.toLowerCase().includes(term))
    : commands.value

  return matched.slice(0, 12)
})

const grouped = computed(() => {
  const groups = new Map<string, Command[]>()
  for (const command of results.value) {
    groups.set(command.group, [...(groups.get(command.group) ?? []), command])
  }
  return [...groups.entries()]
})

/** Indexul global al unei comenzi în lista afișată — pentru evidențierea cu săgeți. */
const indexOf = (command: Command) => results.value.findIndex((item) => item.id === command.id)

watch(
  () => ui.commandPaletteOpen,
  async (open) => {
    if (!open) return
    query.value = ''
    activeIndex.value = 0
    await nextTick()
    input.value?.focus()
  }
)

watch(query, () => (activeIndex.value = 0))

function move(step: number) {
  const count = results.value.length
  if (!count) return
  activeIndex.value = (activeIndex.value + step + count) % count
}

function run(command?: Command) {
  const target = command ?? results.value[activeIndex.value]
  if (!target) return

  ui.toggleCommandPalette(false)
  target.run()
}
</script>

<template>
  <Transition name="fade">
    <div v-if="ui.commandPaletteOpen" class="overlay" @click.self="ui.toggleCommandPalette(false)">
      <div class="palette" role="dialog" aria-label="Paletă de comenzi">
        <input
          ref="input"
          v-model="query"
          class="palette__input"
          placeholder="Caută proiecte, sarcini sau comenzi…"
          aria-label="Caută o comandă"
          @keydown.down.prevent="move(1)"
          @keydown.up.prevent="move(-1)"
          @keydown.enter.prevent="run()"
          @keydown.esc="ui.toggleCommandPalette(false)"
        />

        <div v-if="results.length" class="palette__results">
          <section v-for="[group, items] in grouped" :key="group">
            <p class="palette__group">{{ group }}</p>
            <button
              v-for="command in items"
              :key="command.id"
              type="button"
              class="palette__item"
              :class="{ 'palette__item--active': indexOf(command) === activeIndex }"
              @click="run(command)"
              @mouseenter="activeIndex = indexOf(command)"
            >
              <span class="palette__label">{{ command.label }}</span>
              <span v-if="command.hint" class="palette__hint">{{ command.hint }}</span>
            </button>
          </section>
        </div>

        <p v-else class="palette__empty">Nimic nu se potrivește cu „{{ query }}”.</p>

        <footer class="palette__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> navighează</span>
          <span><kbd>Enter</kbd> alege</span>
          <span><kbd>Esc</kbd> închide</span>
        </footer>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 70;
  padding: 12vh 16px 16px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  background: rgba(0, 0, 0, 0.3);
}

.palette {
  width: min(560px, 100%);
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lifted);
  overflow: hidden;
}

.palette__input {
  padding: calc(var(--step) * 2);
  background: none;
  border: none;
  border-bottom: 1px solid var(--border);
  font-size: 15px;
}

.palette__input:focus {
  outline: none;
}

.palette__results {
  overflow-y: auto;
  padding: 6px;
}

.palette__group {
  padding: var(--step) var(--step) 4px;
  color: var(--text-faint);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.palette__item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  text-align: left;
}

.palette__item--active {
  background: var(--surface-hover);
}

.palette__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.palette__hint {
  flex-shrink: 0;
  color: var(--text-faint);
  font-size: 11px;
}

.palette__empty {
  padding: calc(var(--step) * 3);
  color: var(--text-faint);
  font-size: 13px;
  text-align: center;
}

.palette__foot {
  display: flex;
  gap: calc(var(--step) * 2);
  padding: var(--step) calc(var(--step) * 2);
  border-top: 1px solid var(--border);
  background: var(--surface-soft);
  color: var(--text-faint);
  font-size: 11px;
}

kbd {
  display: inline-block;
  min-width: 16px;
  margin-right: 3px;
  padding: 0 4px;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  font-family: var(--font);
  font-size: 10px;
  text-align: center;
}
</style>
