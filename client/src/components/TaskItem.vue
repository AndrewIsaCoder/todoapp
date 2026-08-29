<script>
export default {
  name: 'TaskItem',
  props: {
    task: {
      type: Object,
      required: true
    }
  },
  emits: ['toggle-complete', 'delete-task'],
  computed: {
    priorityLabel() {
      const labels = { High: 'Ridicată', Medium: 'Medie', Low: 'Scăzută' }
      return labels[this.task.priority] || this.task.priority
    },
    statusLabel() {
      return this.task.completed ? 'Finalizată' : 'Activă'
    },
    toggleLabel() {
      return this.task.completed ? 'Reactivează' : 'Finalizează'
    },
    isHighPriority() {
      return this.task.priority === 'High'
    },
    priorityClass() {
      return `pill--${this.task.priority.toLowerCase()}`
    }
  }
}
</script>

<template>
  <li
    class="task"
    :class="{
      'task--done': task.completed,
      'task--high': isHighPriority && !task.completed
    }"
  >
    <button
      type="button"
      class="task__check"
      :class="{ 'task__check--done': task.completed }"
      :aria-label="toggleLabel"
      :title="toggleLabel"
      @click="$emit('toggle-complete', task.id)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-6" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <div class="task__body">
      <p class="task__title">{{ task.title }}</p>
      <div class="task__tags">
        <span class="pill" :class="priorityClass">{{ priorityLabel }}</span>
        <span v-show="task.completed" class="task__status">{{ statusLabel }}</span>
      </div>
    </div>

    <div class="task__actions">
      <button type="button" class="action" @click="$emit('toggle-complete', task.id)">
        {{ toggleLabel }}
      </button>
      <button
        type="button"
        class="action action--danger"
        @click="$emit('delete-task', task.id)"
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
  padding: calc(var(--step) * 2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  transition: border-color 0.18s var(--ease);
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

.task--done .task__title {
  color: var(--text-faint);
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.task__check {
  flex-shrink: 0;
  cursor: pointer;
  width: 20px;
  height: 20px;
  margin-top: 2px;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--border-strong);
  border-radius: 50%;
  color: transparent;
  transition: all 0.18s var(--ease);
}

.task__check svg {
  width: 12px;
  height: 12px;
}

.task__check:hover {
  border-color: var(--text-soft);
  color: var(--text-faint);
}

.task__check:active {
  transform: scale(0.92);
}

.task__check--done {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.task__check--done:hover {
  color: var(--accent-contrast);
}

.task__body {
  flex: 1;
  min-width: 0;
}

.task__title {
  font-size: 15px;
  word-break: break-word;
}

.task__tags {
  display: flex;
  align-items: center;
  gap: var(--step);
  margin-top: 5px;
}

.pill {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--surface-soft);
  color: var(--text-soft);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
}

.pill--high {
  background: var(--high-soft);
  color: var(--high);
}

.pill--medium {
  background: var(--medium-soft);
  color: var(--medium);
}

.pill--low {
  background: var(--low-soft);
  color: var(--low);
}

.task--done .pill {
  background: transparent;
  color: var(--text-faint);
  padding-left: 0;
}

.task__status {
  color: var(--text-faint);
  font-size: 12px;
}

.task__actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.action {
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  font-size: 12px;
  transition: all 0.18s var(--ease);
}

.action:hover {
  background: var(--surface-soft);
  color: var(--text);
}

.action--danger:hover {
  color: var(--high);
}

@media (max-width: 480px) {
  .task__actions {
    flex-direction: column;
    align-items: flex-end;
  }
}
</style>
