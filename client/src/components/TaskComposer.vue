<script setup lang="ts">
import { ref } from 'vue'
import { ApiError } from '@/lib/api'
import { useTasksStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import type { Priority } from '@/types'

const tasks = useTasksStore()
const ui = useUiStore()

const title = ref('')
const priority = ref<Priority>('Medium')
const dueDate = ref('')
const showError = ref(false)
const input = ref<HTMLInputElement | null>(null)

defineExpose({ focus: () => input.value?.focus() })

async function submit() {
  const value = title.value.trim()

  if (!value) {
    showError.value = true
    input.value?.focus()
    return
  }

  const payload = {
    title: value,
    priority: priority.value,
    dueDate: dueDate.value || null
  }

  title.value = ''
  dueDate.value = ''
  showError.value = false

  try {
    await tasks.create(payload)
  } catch (error) {
    title.value = payload.title
    ui.error(error instanceof ApiError ? error.message : 'Sarcina nu a putut fi adăugată')
  }
}
</script>

<template>
  <div class="composer">
    <form class="composer__row" :class="{ 'composer--error': showError }" @submit.prevent="submit">
      <input
        ref="input"
        v-model="title"
        class="composer__input"
        type="text"
        placeholder="Adaugă o sarcină și apasă Enter…"
        aria-label="Denumirea sarcinii"
        maxlength="200"
        @input="showError = false"
        @keydown.enter.prevent="submit"
      />

      <div class="composer__controls">
        <input
          v-model="dueDate"
          class="composer__date"
          type="date"
          aria-label="Termen limită"
          :title="dueDate ? `Termen: ${dueDate}` : 'Adaugă un termen'"
        />

        <select v-model="priority" class="composer__select" aria-label="Prioritate">
          <option value="High">Ridicată</option>
          <option value="Medium">Medie</option>
          <option value="Low">Scăzută</option>
        </select>

        <button type="submit" class="btn btn--primary">Adaugă</button>
      </div>
    </form>

    <p v-if="showError" class="form-error composer__hint">Scrie mai întâi denumirea sarcinii.</p>
  </div>
</template>

<style scoped>
.composer__row {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 6px 6px calc(var(--step) * 2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  transition: border-color 0.18s var(--ease);
}

.composer__row:focus-within {
  border-color: var(--border-strong);
}

.composer--error {
  border-color: var(--danger);
}

.composer__input {
  flex: 1;
  min-width: 0;
  padding: 6px 0;
  background: none;
  border: none;
}

.composer__input:focus {
  outline: none;
}

.composer__input::placeholder {
  color: var(--text-faint);
}

.composer__controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.composer__date,
.composer__select {
  padding: 6px 8px;
  background: var(--surface-soft);
  border: none;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 12px;
  cursor: pointer;
}

.composer__date {
  color: var(--text-faint);
}

.composer__hint {
  margin-top: 6px;
  padding-left: 2px;
}

@media (max-width: 640px) {
  .composer__row {
    flex-wrap: wrap;
  }

  .composer__input {
    flex-basis: 100%;
    padding-bottom: var(--step);
  }

  .composer__controls {
    width: 100%;
  }

  .composer__controls .btn {
    margin-left: auto;
  }
}
</style>
