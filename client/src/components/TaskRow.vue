<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AppAvatar from '@/components/AppAvatar.vue'
import { formatDueDate, formatDuration, isOverdue, PRIORITY_LABELS } from '@/lib/format'
import type { Task } from '@/types'

const props = defineProps<{ task: Task; canEdit: boolean; selected?: boolean }>()

const emit = defineEmits<{
  toggle: [task: Task]
  remove: [task: Task]
  open: [task: Task]
  rename: [task: Task, title: string]
}>()

const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)

const overdue = computed(() => isOverdue(props.task.dueDate, props.task.completed))
const toggleLabel = computed(() => (props.task.completed ? 'Reactivează' : 'Finalizează'))

async function startEditing() {
  if (!props.canEdit) return
  draft.value = props.task.title
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

function commit() {
  const value = draft.value.trim()
  editing.value = false

  if (value && value !== props.task.title) {
    emit('rename', props.task, value)
  }
}
</script>

<template>
  <li
    class="task"
    :class="{
      'task--done': task.completed,
      'task--high': task.priority === 'High' && !task.completed,
      'task--selected': selected
    }"
  >
    <button
      type="button"
      class="task__check"
      :class="{ 'task__check--done': task.completed }"
      :disabled="!canEdit"
      :aria-label="toggleLabel"
      :title="toggleLabel"
      @click="emit('toggle', task)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3.5 8.5l3 3 6-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>

    <div class="task__body">
      <input
        v-if="editing"
        ref="input"
        v-model="draft"
        class="task__edit"
        maxlength="200"
        @blur="commit"
        @keydown.enter.prevent="commit"
        @keydown.esc="editing = false"
      />
      <button
        v-else
        type="button"
        class="task__title"
        :title="canEdit ? 'Dublu-clic pentru redenumire' : task.title"
        @click="emit('open', task)"
        @dblclick="startEditing"
      >
        {{ task.title }}
      </button>

      <div class="task__meta">
        <span class="pill" :class="`pill--${task.priority.toLowerCase()}`">
          {{ PRIORITY_LABELS[task.priority] }}
        </span>

        <span
          v-if="task.dueDate"
          class="meta"
          :class="{ 'meta--overdue': overdue }"
          :title="`Termen: ${task.dueDate}`"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="2.5" y="3.5" width="11" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" />
            <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
          </svg>
          {{ formatDueDate(task.dueDate) }}
        </span>

        <span v-for="label in task.labels" :key="label.id" class="label">
          <span class="label__dot" :style="{ background: `var(--color-${label.color})` }" />
          {{ label.name }}
        </span>

        <span v-if="task.commentCount" class="meta" :title="`${task.commentCount} comentarii`">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13.5 9.5a2 2 0 01-2 2H6l-3 2.5v-2.5H4.5a2 2 0 01-2-2v-5a2 2 0 012-2h7a2 2 0 012 2z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linejoin="round"
            />
          </svg>
          {{ task.commentCount }}
        </span>

        <span
          v-if="task.subtaskCount"
          class="meta"
          :title="`${task.subtaskDone} din ${task.subtaskCount} pași bifați`"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M2.5 4.5l1.6 1.6L7 3.2M2.5 11.5l1.6 1.6L7 10.2M9 5h4.5M9 12h4.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          {{ task.subtaskDone }}/{{ task.subtaskCount }}
        </span>

        <span
          v-if="task.trackedSeconds || task.timerStartedAt"
          class="meta"
          :class="{ 'meta--running': task.timerStartedAt }"
          :title="task.timerStartedAt ? 'Cronometru pornit' : 'Timp lucrat'"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8.6" r="5.4" fill="none" stroke="currentColor" stroke-width="1.3" />
            <path d="M8 6v2.8l1.8 1.1" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
          </svg>
          {{ formatDuration(task.trackedSeconds) }}
        </span>
      </div>
    </div>

    <AppAvatar
      v-if="task.assignee"
      class="task__assignee"
      :name="task.assignee.name"
      :hue="task.assignee.avatarHue"
      :size="22"
      :title="`Responsabil: ${task.assignee.name}`"
    />

    <div class="task__actions">
      <button type="button" class="action" title="Deschide detaliile" @click="emit('open', task)">
        Detalii
      </button>
      <button
        v-if="canEdit"
        type="button"
        class="action action--danger"
        title="Șterge sarcina"
        @click="emit('remove', task)"
      >
        Șterge
      </button>
    </div>
  </li>
</template>

<style scoped>
.task {
  display: flex;
  align-items: flex-start;
  gap: calc(var(--step) * 1.5);
  padding: calc(var(--step) * 1.5) calc(var(--step) * 2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  transition: border-color 0.18s var(--ease), background-color 0.18s var(--ease);
}

.task:hover {
  border-color: var(--border-strong);
}

.task--high {
  box-shadow: inset 2px 0 0 var(--high), var(--shadow);
}

.task--done {
  background: var(--surface-soft);
  border-color: transparent;
  box-shadow: none;
}

.task--selected {
  border-color: var(--text-soft);
}

.task__check {
  flex-shrink: 0;
  width: 19px;
  height: 19px;
  margin-top: 3px;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--border-strong);
  border-radius: 50%;
  color: transparent;
  transition: all 0.18s var(--ease);
}

.task__check svg {
  width: 11px;
  height: 11px;
}

.task__check:not(:disabled):hover {
  border-color: var(--text-soft);
  color: var(--text-faint);
}

.task__check:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.task__check--done {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.task__check--done:hover {
  color: var(--accent-contrast);
}

.task__check:active {
  transform: scale(0.92);
}

.task__body {
  flex: 1;
  min-width: 0;
}

.task__title {
  display: block;
  width: 100%;
  text-align: left;
  font-size: 15px;
  line-height: 1.45;
  word-break: break-word;
}

.task--done .task__title {
  color: var(--text-faint);
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.task__edit {
  width: 100%;
  padding: 0;
  background: none;
  border: none;
  font-size: 15px;
  line-height: 1.45;
}

.task__edit:focus {
  outline: none;
}

.task__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 5px;
}

.meta,
.label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-faint);
  font-size: 11px;
}

.meta svg {
  width: 11px;
  height: 11px;
}

.meta--overdue {
  color: var(--danger);
  font-weight: 500;
}

.meta--running {
  color: var(--accent);
  font-weight: 500;
}

.label__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.task__assignee {
  margin-top: 2px;
}

.task__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.action {
  padding: 3px 7px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  font-size: 12px;
  transition: all 0.18s var(--ease);
}

.action:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.action--danger:hover {
  color: var(--danger);
}

@media (max-width: 640px) {
  .task__actions {
    flex-direction: column;
    align-items: flex-end;
  }
}
</style>
