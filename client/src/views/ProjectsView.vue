<script setup lang="ts">
import { computed, onMounted } from 'vue'
import AppShell from '@/components/AppShell.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'
import { useShortcuts } from '@/lib/shortcuts'

const auth = useAuthStore()
const projects = useProjectsStore()
const ui = useUiStore()

onMounted(() => {
  if (!projects.loaded) projects.fetchAll()
})

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 5) return 'Noapte bună'
  if (hour < 12) return 'Bună dimineața'
  if (hour < 18) return 'Bună ziua'
  return 'Bună seara'
})

const totals = computed(() => ({
  projects: projects.active.length,
  open: projects.active.reduce((sum, project) => sum + project.openTaskCount, 0),
  shared: projects.active.filter((project) => project.memberCount > 1).length
}))

const roleLabel = { owner: 'Proprietar', editor: 'Editor', viewer: 'Vizualizare' } as const

useShortcuts({
  onPalette: () => ui.toggleCommandPalette(),
  onEscape: () => ui.toggleSidebar(false)
})
</script>

<template>
  <AppShell>
    <div class="page">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Proiecte
      </button>

      <header class="head">
        <p class="eyebrow">{{ greeting }}, {{ auth.user?.name?.split(' ')[0] }}</p>
        <h1 class="head__title">Proiectele tale</h1>
        <p class="head__meta">
          {{ totals.projects }} {{ totals.projects === 1 ? 'proiect' : 'proiecte' }} ·
          {{ totals.open }} {{ totals.open === 1 ? 'sarcină deschisă' : 'sarcini deschise' }}
          <template v-if="totals.shared"> · {{ totals.shared }} partajate</template>
        </p>
      </header>

      <p v-if="projects.loading && !projects.loaded" class="state">Se încarcă…</p>

      <div v-else-if="!projects.active.length" class="empty">
        <p class="empty__title">Niciun proiect deocamdată</p>
        <p class="empty__text">
          Creează primul proiect din bara laterală ca să începi să adaugi sarcini.
        </p>
      </div>

      <ul v-else class="grid">
        <li v-for="project in projects.active" :key="project.id">
          <RouterLink class="card project" :to="`/proiecte/${project.id}`">
            <div class="project__head">
              <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
              <h2 class="project__name">{{ project.name }}</h2>
              <span class="pill">{{ roleLabel[project.role] }}</span>
            </div>

            <div class="bar" :aria-label="`Progres ${project.taskCount ? Math.round(((project.taskCount - project.openTaskCount) / project.taskCount) * 100) : 0}%`">
              <span
                class="bar__fill"
                :style="{
                  width: project.taskCount
                    ? `${((project.taskCount - project.openTaskCount) / project.taskCount) * 100}%`
                    : '0%',
                  background: `var(--color-${project.color})`
                }"
              />
            </div>

            <p class="project__meta">
              <span>{{ project.openTaskCount }} deschise</span>
              <span>{{ project.taskCount }} în total</span>
              <span>{{ project.memberCount }} {{ project.memberCount === 1 ? 'membru' : 'membri' }}</span>
            </p>
          </RouterLink>
        </li>
      </ul>
    </div>
  </AppShell>
</template>

<style scoped>
.page {
  max-width: 900px;
  margin: 0 auto;
  padding: calc(var(--step) * 7) calc(var(--step) * 4) calc(var(--step) * 10);
}

.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.head {
  margin-bottom: calc(var(--step) * 4);
}

.head__title {
  margin-top: 4px;
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.head__meta {
  margin-top: 2px;
  color: var(--text-soft);
  font-size: 14px;
}

.state {
  color: var(--text-faint);
  font-size: 14px;
}

.empty {
  padding: calc(var(--step) * 6);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  text-align: center;
}

.empty__title {
  font-weight: 500;
}

.empty__text {
  margin-top: 4px;
  color: var(--text-faint);
  font-size: 13px;
}

.grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: calc(var(--step) * 1.5);
}

.project {
  display: block;
  padding: calc(var(--step) * 2);
  transition: border-color 0.18s var(--ease), transform 0.18s var(--ease);
}

.project:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.project__head {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.project__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 500;
}

.bar {
  height: 3px;
  margin: calc(var(--step) * 1.5) 0 var(--step);
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.bar__fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.3s var(--ease);
}

.project__meta {
  display: flex;
  gap: var(--step);
  color: var(--text-faint);
  font-size: 12px;
}

.project__meta span + span::before {
  content: '·';
  margin-right: var(--step);
}

@media (max-width: 900px) {
  .page {
    padding: calc(var(--step) * 3) calc(var(--step) * 2.5) calc(var(--step) * 8);
  }

  .drawer-toggle {
    display: inline-flex;
  }
}
</style>
