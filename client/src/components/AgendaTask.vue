<script setup lang="ts">
import { computed } from 'vue'
import { formatDueDate, formatDuration, isOverdue, PRIORITY_LABELS } from '@/lib/format'
import { useTimerStore } from '@/stores/timer'
import type { Task } from '@/types'

/**
 * O sarcină afișată în afara proiectului ei: în panou, în agenda zilei sau în
 * calendar. Spre deosebire de rândul din proiect, arată și proiectul de
 * proveniență și pornește direct o sesiune de concentrare.
 */
const props = defineProps<{ task: Task; showProject?: boolean; compact?: boolean }>()
const emit = defineEmits<{ toggle: [Task]; open: [Task] }>()

const timer = useTimerStore()

const overdue = computed(() => isOverdue(props.task.dueDate, props.task.completed))
const isTimed = computed(() => timer.taskId === props.task.id && timer.running)
const steps = computed(() =>
  props.task.subtaskCount ? `${props.task.subtaskDone}/${props.task.subtaskCount} pași` : ''
)
</script>

<template>
  <div class="row" :class="{ 'row--done': task.completed, 'row--compact': compact }">
    <button
      type="button"
      class="row__check"
      :class="{ 'row__check--done': task.completed }"
      :aria-pressed="task.completed"
      :title="task.completed ? 'Redeschide' : 'Marchează ca finalizată'"
      @click="emit('toggle', task)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M4 8.4l2.6 2.6L12 5.6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <button type="button" class="row__body" @click="emit('open', task)">
      <span class="row__title">{{ task.title }}</span>

      <span class="row__meta">
        <RouterLink
          v-if="showProject && task.projectId"
          class="row__project"
          :to="`/proiecte/${task.projectId}`"
          @click.stop
        >
          <span class="dot" :style="{ background: `var(--color-${task.projectColor ?? 'slate'})` }" />
          {{ task.projectName }}
        </RouterLink>

        <span v-if="task.dueDate" class="row__due" :class="{ 'row__due--late': overdue }">
          {{ formatDueDate(task.dueDate) }}
        </span>

        <span v-if="task.priority !== 'Medium'" class="pill" :class="`pill--${task.priority.toLowerCase()}`">
          {{ PRIORITY_LABELS[task.priority] }}
        </span>

        <span v-if="steps" class="row__hint">{{ steps }}</span>

        <span v-if="task.trackedSeconds" class="row__hint numeric">
          {{ formatDuration(task.trackedSeconds) }} lucrate
        </span>
      </span>
    </button>

    <button
      v-if="!task.completed"
      type="button"
      class="row__focus"
      :class="{ 'row__focus--on': isTimed }"
      :title="isTimed ? 'Sesiune în desfășurare' : 'Pornește o sesiune de concentrare'"
      @click="timer.focusOn(task)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8.6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.4" />
        <path d="M8 6v2.8l1.8 1.1M6.2 1.6h3.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      </svg>
      <span class="sr-only">Pornește cronometrul</span>
    </button>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: flex-start;
  gap: var(--step);
  padding: 8px;
  border-radius: var(--radius-sm);
  transition: background-color 0.18s var(--ease);
}

.row:hover {
  background: var(--surface-hover);
}

.row--compact {
  padding: 5px 6px;
}

.row__check {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  margin-top: 2px;
  border: 1.5px solid var(--border-strong);
  border-radius: 5px;
  color: transparent;
  transition: all 0.18s var(--ease);
}

.row__check svg {
  width: 12px;
  height: 12px;
}

.row__check:hover {
  border-color: var(--text-soft);
}

.row__check--done {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.row__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
}

.row__title {
  font-size: 14px;
  line-height: 1.4;
}

.row--done .row__title {
  color: var(--text-faint);
  text-decoration: line-through;
}

.row__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--text-faint);
  font-size: 12px;
}

.row__project {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-soft);
}

.row__project:hover {
  color: var(--text);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.row__due--late {
  color: var(--danger);
  font-weight: 500;
}

.row__hint {
  color: var(--text-faint);
}

.row__focus {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  color: var(--text-faint);
  opacity: 0;
  transition: all 0.18s var(--ease);
}

.row:hover .row__focus,
.row__focus--on {
  opacity: 1;
}

.row__focus svg {
  width: 15px;
  height: 15px;
}

.row__focus:hover {
  background: var(--surface);
  color: var(--text);
}

.row__focus--on {
  color: var(--accent);
}

@media (hover: none) {
  .row__focus {
    opacity: 1;
  }
}
</style>
