<script setup lang="ts">
import { ref } from 'vue'
import { useProjectsStore } from '@/stores/projects'
import { useTasksStore, type StatusFilter } from '@/stores/tasks'

const tasks = useTasksStore()
const projects = useProjectsStore()

const search = ref<HTMLInputElement | null>(null)
defineExpose({ focusSearch: () => search.value?.focus() })

const statuses: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Toate' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Finalizate' }
]
</script>

<template>
  <div class="toolbar">
    <div class="tabs" role="group" aria-label="Filtrare după status">
      <button
        v-for="status in statuses"
        :key="status.value"
        type="button"
        class="tab"
        :class="{ 'tab--active': tasks.filters.status === status.value }"
        @click="tasks.filters.status = status.value"
      >
        {{ status.label }}
      </button>
    </div>

    <div class="controls">
      <label class="search">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4" />
          <path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </svg>
        <input
          ref="search"
          v-model="tasks.filters.search"
          type="search"
          class="search__input"
          placeholder="Caută…"
          aria-label="Caută în sarcini"
        />
      </label>

      <select v-model="tasks.filters.priority" class="select" aria-label="Filtrare după prioritate">
        <option value="all">Orice prioritate</option>
        <option value="High">Ridicată</option>
        <option value="Medium">Medie</option>
        <option value="Low">Scăzută</option>
      </select>

      <select v-model="tasks.filters.assigneeId" class="select" aria-label="Filtrare după responsabil">
        <option value="all">Oricine</option>
        <option value="none">Fără responsabil</option>
        <option v-for="member in projects.members" :key="member.id" :value="member.id">
          {{ member.name }}
        </option>
      </select>

      <select
        v-if="tasks.labels.length"
        v-model="tasks.filters.labelId"
        class="select"
        aria-label="Filtrare după etichetă"
      >
        <option value="all">Orice etichetă</option>
        <option v-for="label in tasks.labels" :key="label.id" :value="label.id">
          {{ label.name }}
        </option>
      </select>

      <select v-model="tasks.filters.sort" class="select" aria-label="Ordonare">
        <option value="manual">Ordine manuală</option>
        <option value="priority">După prioritate</option>
        <option value="due">După termen</option>
      </select>

      <button
        v-if="tasks.isFiltered"
        type="button"
        class="reset"
        title="Șterge filtrele"
        @click="tasks.resetFilters()"
      >
        Resetează
      </button>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--step);
  padding-bottom: calc(var(--step) * 1.5);
  border-bottom: 1px solid var(--border);
}

.tabs {
  display: flex;
  gap: 2px;
}

.tab {
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  font-size: 13px;
  transition: all 0.18s var(--ease);
}

.tab:hover {
  color: var(--text);
}

.tab--active {
  background: var(--surface-soft);
  color: var(--text);
  font-weight: 500;
}

.controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.search {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  transition: border-color 0.18s var(--ease);
}

.search:focus-within {
  border-color: var(--border-strong);
}

.search svg {
  width: 12px;
  height: 12px;
}

.search__input {
  width: 110px;
  background: none;
  border: none;
  font-size: 13px;
}

.search__input:focus {
  outline: none;
}

.search__input::-webkit-search-cancel-button {
  cursor: pointer;
}

.select {
  padding: 3px 4px;
  background: none;
  border: none;
  color: var(--text-faint);
  font-size: 13px;
  cursor: pointer;
  transition: color 0.18s var(--ease);
}

.select:hover {
  color: var(--text);
}

.reset {
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  color: var(--danger);
  font-size: 12px;
}

.reset:hover {
  background: var(--high-soft);
}
</style>
