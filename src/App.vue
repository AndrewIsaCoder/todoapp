<script>
import TaskForm from './components/TaskForm.vue'
import TaskItem from './components/TaskItem.vue'

export default {
  name: 'App',
  components: { TaskForm, TaskItem },
  data() {
    return {
      tasks: [
        { id: 1, title: 'Învață bazele Vue', completed: true, priority: 'High' },
        { id: 2, title: 'Exersează directivele Vue', completed: false, priority: 'Medium' },
        { id: 3, title: 'Creează aplicația To Do', completed: false, priority: 'Low' }
      ],
      nextTaskId: 4
    }
  },
  methods: {
    toggleComplete(taskId) {
      const task = this.tasks.find((item) => item.id === taskId)
      if (task) {
        task.completed = !task.completed
      }
    },
    deleteTask(taskId) {
      this.tasks = this.tasks.filter((item) => item.id !== taskId)
    },
    addTask({ title, priority }) {
      this.tasks.push({
        id: this.nextTaskId++,
        title,
        completed: false,
        priority
      })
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

      <TaskForm @add-task="addTask" />

      <p v-if="tasks.length === 0" class="empty">
        Nu există sarcini. Adaugă prima sarcină mai sus.
      </p>

      <ul v-else class="list">
        <TaskItem
          v-for="task in tasks"
          :key="task.id"
          :task="task"
          @toggle-complete="toggleComplete"
          @delete-task="deleteTask"
        />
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

.empty {
  padding: calc(var(--step) * 5) calc(var(--step) * 2);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  color: var(--text-faint);
  font-size: 14px;
  text-align: center;
}

</style>
