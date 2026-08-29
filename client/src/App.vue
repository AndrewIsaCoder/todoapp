<script>
import TaskFilters from './components/TaskFilters.vue'
import TaskForm from './components/TaskForm.vue'
import TaskItem from './components/TaskItem.vue'

const STORAGE_KEY = 'todoapp.tasks'

export default {
  name: 'App',
  components: { TaskFilters, TaskForm, TaskItem },
  data() {
    return {
      tasks: [
        { id: 1, title: 'Învață bazele Vue', completed: true, priority: 'High' },
        { id: 2, title: 'Exersează directivele Vue', completed: false, priority: 'Medium' },
        { id: 3, title: 'Creează aplicația To Do', completed: false, priority: 'Low' }
      ],
      nextTaskId: 4,
      statusFilter: 'all',
      priorityFilter: 'all'
    }
  },
  computed: {
    filteredTasks() {
      return this.tasks.filter((task) => {
        const matchesStatus =
          this.statusFilter === 'all' ||
          (this.statusFilter === 'active' && !task.completed) ||
          (this.statusFilter === 'completed' && task.completed)

        const matchesPriority =
          this.priorityFilter === 'all' || task.priority === this.priorityFilter

        return matchesStatus && matchesPriority
      })
    },
    remainingCount() {
      return this.tasks.filter((task) => !task.completed).length
    },
    todayLabel() {
      return new Date().toLocaleDateString('ro-RO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      })
    }
  },
  watch: {
    tasks: {
      deep: true,
      handler(tasks) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
        } catch (error) {
          console.warn('Sarcinile nu au putut fi salvate local.', error)
        }
      }
    }
  },
  created() {
    this.loadTasks()
  },
  methods: {
    loadTasks() {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
        if (Array.isArray(saved) && saved.length > 0) {
          this.tasks = saved
          this.nextTaskId = Math.max(...saved.map((task) => task.id)) + 1
        }
      } catch (error) {
        console.warn('Sarcinile salvate nu au putut fi citite.', error)
      }
    },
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
        <p class="masthead__date">{{ todayLabel }}</p>
        <h1 class="masthead__title">Sarcini</h1>
        <p class="masthead__subtitle">
          {{ remainingCount }} {{ remainingCount === 1 ? 'sarcină rămasă' : 'sarcini rămase' }}
        </p>
      </header>

      <TaskForm @add-task="addTask" />

      <TaskFilters
        v-model:status-filter="statusFilter"
        v-model:priority-filter="priorityFilter"
        :visible-count="filteredTasks.length"
      />

      <p v-if="filteredTasks.length === 0" class="empty">
        {{
          tasks.length === 0
            ? 'Nu există sarcini. Adaugă prima sarcină mai sus.'
            : 'Nicio sarcină nu corespunde filtrelor alese.'
        }}
      </p>

      <TransitionGroup v-else tag="ul" name="task" class="list">
        <TaskItem
          v-for="task in filteredTasks"
          :key="task.id"
          :task="task"
          @toggle-complete="toggleComplete"
          @delete-task="deleteTask"
        />
      </TransitionGroup>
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

.masthead__date {
  margin-bottom: 6px;
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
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
  position: relative;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--step);
}

.task-enter-active,
.task-leave-active {
  transition: opacity 0.22s var(--ease), transform 0.22s var(--ease);
}

.task-enter-from,
.task-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.task-leave-active {
  position: absolute;
  width: 100%;
}

.task-move {
  transition: transform 0.22s var(--ease);
}

@media (prefers-reduced-motion: reduce) {
  .task-enter-active,
  .task-leave-active,
  .task-move {
    transition: none;
  }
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
