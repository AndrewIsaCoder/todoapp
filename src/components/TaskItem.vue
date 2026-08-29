<script>
export default {
  name: 'TaskItem',
  props: {
    task: {
      type: Object,
      required: true
    }
  },
  computed: {
    priorityLabel() {
      const labels = { High: 'Ridicată', Medium: 'Medie', Low: 'Scăzută' }
      return labels[this.task.priority] || this.task.priority
    },
    statusLabel() {
      return this.task.completed ? 'Finalizată' : 'Activă'
    }
  }
}
</script>

<template>
  <li class="task">
    <div class="task__body">
      <p class="task__title">{{ task.title }}</p>
      <div class="task__tags">
        <span class="pill">{{ priorityLabel }}</span>
        <span class="task__status">{{ statusLabel }}</span>
      </div>
    </div>
  </li>
</template>

<style scoped>
.task {
  display: flex;
  align-items: flex-start;
  gap: calc(var(--step) * 2);
  padding: calc(var(--step) * 2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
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

.task__status {
  color: var(--text-faint);
  font-size: 12px;
}
</style>
