<script>
export default {
  name: 'TaskForm',
  emits: ['add-task'],
  data() {
    return {
      newTaskTitle: '',
      newTaskPriority: 'Medium',
      showError: false
    }
  },
  methods: {
    submitTask() {
      const title = this.newTaskTitle.trim()

      if (!title) {
        this.showError = true
        return
      }

      this.$emit('add-task', { title, priority: this.newTaskPriority })
      this.newTaskTitle = ''
      this.newTaskPriority = 'Medium'
      this.showError = false
    },
    clearError() {
      if (this.showError) {
        this.showError = false
      }
    }
  }
}
</script>

<template>
  <form class="form" @submit.prevent="submitTask">
    <div class="form__row" :class="{ 'form__row--error': showError }">
      <input
        v-model="newTaskTitle"
        type="text"
        class="form__input"
        placeholder="Adaugă o sarcină nouă…"
        aria-label="Denumirea sarcinii"
        @input="clearError"
      />

      <select
        v-model="newTaskPriority"
        class="form__select"
        aria-label="Prioritatea sarcinii"
      >
        <option value="High">Ridicată</option>
        <option value="Medium">Medie</option>
        <option value="Low">Scăzută</option>
      </select>

      <button type="submit" class="form__submit">Adaugă</button>
    </div>

    <p v-if="showError" class="form__error">Scrie mai întâi denumirea sarcinii.</p>
  </form>
</template>

<style scoped>
.form {
  margin-bottom: calc(var(--step) * 3);
}

.form__row {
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

.form__row:focus-within {
  border-color: var(--border-strong);
}

.form__row--error {
  border-color: var(--high);
}

.form__input {
  flex: 1;
  min-width: 0;
  border: none;
  background: none;
  padding: 6px 0;
  font-size: 15px;
}

.form__input::placeholder {
  color: var(--text-faint);
}

.form__input:focus {
  outline: none;
}

.form__select {
  border: none;
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
  padding: 6px 8px;
  font-size: 13px;
  color: var(--text-soft);
  cursor: pointer;
}

.form__submit {
  padding: 7px 14px;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 13px;
  font-weight: 500;
  transition: opacity 0.18s var(--ease);
}

.form__submit:hover {
  opacity: 0.85;
}

.form__error {
  margin-top: var(--step);
  padding-left: 2px;
  color: var(--high);
  font-size: 12px;
}

@media (max-width: 480px) {
  .form__row {
    flex-wrap: wrap;
  }

  .form__input {
    flex-basis: 100%;
    padding: 6px 0 var(--step);
  }

  .form__select {
    flex: 1;
  }
}
</style>
