<script>
export default {
  name: 'App',
  data() {
    return {
      tasks: [
        { id: 1, title: 'Învață bazele Vue', completed: true, priority: 'High' },
        { id: 2, title: 'Exersează directivele Vue', completed: false, priority: 'Medium' },
        { id: 3, title: 'Creează aplicația To Do', completed: false, priority: 'Low' }
      ]
    }
  }
}
</script>

<template>
  <div class="app">
    <main class="shell">
      <header class="masthead">
        <h1 class="masthead__title">Sarcini</h1>
        <p class="masthead__subtitle">Ce ai de făcut astăzi</p>
      </header>

      <ul class="list">
        <li v-for="task in tasks" :key="task.id" class="task">
          <span class="task__title">{{ task.title }}</span>
          <span class="task__meta">{{ task.priority }}</span>
          <span class="task__meta">{{ task.completed ? 'Finalizată' : 'Activă' }}</span>
        </li>
      </ul>
    </main>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  justify-content: center;
  padding: calc(var(--step) * 8) calc(var(--step) * 3);
}

.shell {
  width: 100%;
  max-width: 620px;
}

.masthead {
  margin-bottom: calc(var(--step) * 5);
}

.masthead__title {
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.masthead__subtitle {
  margin-top: 2px;
  color: var(--text-soft);
  font-size: 14px;
}

.list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--step);
}

.task {
  display: flex;
  align-items: center;
  gap: calc(var(--step) * 2);
  padding: calc(var(--step) * 2);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.task__title {
  flex: 1;
}

.task__meta {
  color: var(--text-soft);
  font-size: 13px;
}
</style>
