<script>
export default {
  name: 'TaskFilters',
  props: {
    statusFilter: {
      type: String,
      required: true
    },
    priorityFilter: {
      type: String,
      required: true
    },
    visibleCount: {
      type: Number,
      required: true
    }
  },
  emits: ['update:statusFilter', 'update:priorityFilter'],
  data() {
    return {
      statusOptions: [
        { value: 'all', label: 'Toate' },
        { value: 'active', label: 'Active' },
        { value: 'completed', label: 'Finalizate' }
      ]
    }
  }
}
</script>

<template>
  <div class="filters">
    <div class="filters__group" role="group" aria-label="Filtrare după status">
      <button
        v-for="option in statusOptions"
        :key="option.value"
        type="button"
        class="tab"
        :class="{ 'tab--active': statusFilter === option.value }"
        @click="$emit('update:statusFilter', option.value)"
      >
        {{ option.label }}
      </button>
    </div>

    <div class="filters__right">
      <span class="filters__count">{{ visibleCount }}</span>
      <select
        class="filters__select"
        :value="priorityFilter"
        aria-label="Filtrare după prioritate"
        @change="$emit('update:priorityFilter', $event.target.value)"
      >
        <option value="all">Orice prioritate</option>
        <option value="High">Ridicată</option>
        <option value="Medium">Medie</option>
        <option value="Low">Scăzută</option>
      </select>
    </div>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  margin-bottom: calc(var(--step) * 2);
  padding-bottom: calc(var(--step) * 1.5);
  border-bottom: 1px solid var(--border);
}

.filters__group {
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

.filters__right {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.filters__count {
  color: var(--text-faint);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.filters__select {
  border: none;
  background: none;
  color: var(--text-faint);
  font-size: 13px;
  cursor: pointer;
  transition: color 0.18s var(--ease);
}

.filters__select:hover {
  color: var(--text);
}

@media (max-width: 480px) {
  .filters {
    flex-wrap: wrap;
  }
}
</style>
