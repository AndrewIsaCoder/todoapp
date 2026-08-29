<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError } from '@/lib/api'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'
import type { ProjectColor } from '@/types'

const projects = useProjectsStore()
const ui = useUiStore()
const router = useRouter()

const creating = ref(false)
const draftName = ref('')
const draftColor = ref<ProjectColor>('slate')
const input = ref<HTMLInputElement | null>(null)

const colors: ProjectColor[] = ['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']

async function startCreating() {
  creating.value = true
  await nextTick()
  input.value?.focus()
}

function cancel() {
  creating.value = false
  draftName.value = ''
  draftColor.value = 'slate'
}

async function submit() {
  const name = draftName.value.trim()
  if (!name) return

  try {
    const project = await projects.create({ name, color: draftColor.value })
    cancel()
    ui.toggleSidebar(false)
    router.push(`/proiecte/${project.id}`)
    ui.success(`Proiectul „${project.name}” a fost creat`)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Proiectul nu a putut fi creat')
  }
}
</script>

<template>
  <nav class="nav" aria-label="Proiecte">
    <div class="nav__head">
      <span class="eyebrow">Proiecte</span>
      <button type="button" class="nav__add" title="Proiect nou" @click="startCreating">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <span class="sr-only">Proiect nou</span>
      </button>
    </div>

    <ul class="nav__list">
      <li v-for="project in projects.active" :key="project.id">
        <RouterLink
          class="nav__item"
          :to="`/proiecte/${project.id}`"
          active-class="nav__item--active"
          @click="ui.toggleSidebar(false)"
        >
          <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
          <span class="nav__name">{{ project.name }}</span>
          <span v-if="project.openTaskCount" class="nav__count">{{ project.openTaskCount }}</span>
        </RouterLink>
      </li>

      <li v-if="!projects.active.length && !projects.loading" class="nav__empty">
        Niciun proiect încă.
      </li>
    </ul>

    <form v-if="creating" class="draft" @submit.prevent="submit">
      <input
        ref="input"
        v-model="draftName"
        class="draft__input"
        placeholder="Numele proiectului"
        maxlength="80"
        @keydown.enter.prevent="submit"
        @keydown.esc="cancel"
      />
      <div class="draft__colors">
        <button
          v-for="color in colors"
          :key="color"
          type="button"
          class="draft__color"
          :class="{ 'draft__color--active': draftColor === color }"
          :style="{ background: `var(--color-${color})` }"
          :title="color"
          @click="draftColor = color"
        />
      </div>
      <div class="draft__actions">
        <button type="submit" class="btn btn--primary" :disabled="!draftName.trim()">Creează</button>
        <button type="button" class="btn btn--ghost" @click="cancel">Renunță</button>
      </div>
    </form>

    <details v-if="projects.archived.length" class="archive">
      <summary class="archive__summary">Arhivate ({{ projects.archived.length }})</summary>
      <ul class="nav__list">
        <li v-for="project in projects.archived" :key="project.id">
          <RouterLink
            class="nav__item nav__item--muted"
            :to="`/proiecte/${project.id}`"
            active-class="nav__item--active"
          >
            <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
            <span class="nav__name">{{ project.name }}</span>
          </RouterLink>
        </li>
      </ul>
    </details>
  </nav>
</template>

<style scoped>
.nav {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
  overflow-y: auto;
}

.nav__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px;
}

.nav__add {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--text-faint);
  transition: all 0.18s var(--ease);
}

.nav__add svg {
  width: 14px;
  height: 14px;
}

.nav__add:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.nav__list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.nav__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 13px;
  transition: background-color 0.18s var(--ease), color 0.18s var(--ease);
}

.nav__item:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.nav__item--active {
  background: var(--surface);
  color: var(--text);
  font-weight: 500;
  box-shadow: var(--shadow);
}

.nav__item--muted {
  opacity: 0.65;
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.nav__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav__count {
  color: var(--text-faint);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.nav__empty {
  padding: 6px 8px;
  color: var(--text-faint);
  font-size: 12px;
}

.draft {
  display: flex;
  flex-direction: column;
  gap: var(--step);
  padding: var(--step);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.draft__input {
  width: 100%;
  padding: 4px 2px;
  background: none;
  border: none;
  font-size: 13px;
}

.draft__input:focus {
  outline: none;
}

.draft__colors {
  display: flex;
  gap: 6px;
}

.draft__color {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  opacity: 0.45;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.draft__color:hover {
  opacity: 0.8;
}

.draft__color--active {
  opacity: 1;
  transform: scale(1.15);
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px currentColor;
}

.draft__actions {
  display: flex;
  gap: 4px;
}

.draft__actions .btn {
  flex: 1;
  padding: 5px 8px;
  font-size: 12px;
}

.archive {
  margin-top: var(--step);
}

.archive__summary {
  padding: 4px 8px;
  color: var(--text-faint);
  font-size: 12px;
  cursor: pointer;
  list-style: none;
}

.archive__summary::-webkit-details-marker {
  display: none;
}

.archive__summary:hover {
  color: var(--text-soft);
}
</style>
