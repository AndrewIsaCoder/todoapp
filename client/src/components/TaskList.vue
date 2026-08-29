<script setup lang="ts">
import { computed, ref } from 'vue'
import TaskRow from '@/components/TaskRow.vue'
import { ApiError } from '@/lib/api'
import { useTasksStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import type { Task } from '@/types'

const props = defineProps<{ canEdit: boolean; selectedId?: string | null }>()

const emit = defineEmits<{
  toggle: [task: Task]
  remove: [task: Task]
  open: [task: Task]
  rename: [task: Task, title: string]
}>()

const tasks = useTasksStore()
const ui = useUiStore()

const draggingId = ref<string | null>(null)
const dropIndex = ref<number | null>(null)

/** Reordonarea are sens doar în ordinea manuală, nefiltrată. */
const canReorder = computed(
  () => props.canEdit && tasks.filters.sort === 'manual' && !tasks.isFiltered
)

function onDragStart(task: Task, event: DragEvent) {
  if (!canReorder.value) return

  draggingId.value = task.id
  event.dataTransfer?.setData('text/plain', task.id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragOver(index: number, event: DragEvent) {
  if (!draggingId.value) return
  event.preventDefault()

  const element = event.currentTarget as HTMLElement
  const box = element.getBoundingClientRect()
  const isBelowMiddle = event.clientY > box.top + box.height / 2

  dropIndex.value = isBelowMiddle ? index + 1 : index
}

function onDragEnd() {
  draggingId.value = null
  dropIndex.value = null
}

async function onDrop() {
  const id = draggingId.value
  const target = dropIndex.value
  onDragEnd()

  if (!id || target === null) return

  // Indexul se calculează în lista fără elementul mutat.
  const currentIndex = tasks.visible.findIndex((task) => task.id === id)
  const normalized = target > currentIndex ? target - 1 : target
  if (normalized === currentIndex) return

  try {
    await tasks.move(id, normalized)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Ordinea nu a putut fi salvată')
  }
}

/** Alt + săgeți: mută sarcina fără mouse. */
async function moveByKeyboard(task: Task, direction: -1 | 1) {
  if (!canReorder.value) return

  const index = tasks.visible.findIndex((item) => item.id === task.id)
  const target = index + direction

  if (target < 0 || target >= tasks.visible.length) return

  try {
    await tasks.move(task.id, target)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Ordinea nu a putut fi salvată')
  }
}
</script>

<template>
  <TransitionGroup tag="ul" name="task" class="list" @dragend="onDragEnd">
    <li
      v-for="(task, index) in tasks.visible"
      :key="task.id"
      class="slot"
      :class="{
        'slot--dragging': draggingId === task.id,
        'slot--before': dropIndex === index,
        'slot--after': dropIndex === index + 1 && index === tasks.visible.length - 1
      }"
      :draggable="canReorder"
      @dragstart="onDragStart(task, $event)"
      @dragover="onDragOver(index, $event)"
      @drop.prevent="onDrop"
      @keydown.alt.up.prevent="moveByKeyboard(task, -1)"
      @keydown.alt.down.prevent="moveByKeyboard(task, 1)"
      :tabindex="canReorder ? 0 : -1"
      :aria-label="canReorder ? `${task.title}. Alt plus săgeți pentru reordonare.` : undefined"
    >
      <span v-if="canReorder" class="grip" aria-hidden="true">
        <svg viewBox="0 0 10 16">
          <circle cx="3" cy="4" r="1" /><circle cx="7" cy="4" r="1" />
          <circle cx="3" cy="8" r="1" /><circle cx="7" cy="8" r="1" />
          <circle cx="3" cy="12" r="1" /><circle cx="7" cy="12" r="1" />
        </svg>
      </span>

      <TaskRow
        :task="task"
        :can-edit="canEdit"
        :selected="selectedId === task.id"
        @toggle="emit('toggle', $event)"
        @remove="emit('remove', $event)"
        @rename="(item, title) => emit('rename', item, title)"
        @open="emit('open', $event)"
      />
    </li>
  </TransitionGroup>
</template>

<style scoped>
.list {
  position: relative;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.slot {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 2px;
  border-radius: var(--radius);
}

.slot:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.slot > :deep(.task) {
  flex: 1;
  min-width: 0;
}

.slot--dragging {
  opacity: 0.4;
}

.slot--before::before,
.slot--after::after {
  content: '';
  position: absolute;
  left: 16px;
  right: 0;
  height: 2px;
  border-radius: 2px;
  background: var(--accent);
}

.slot--before::before {
  top: -4px;
}

.slot--after::after {
  bottom: -4px;
}

.grip {
  display: grid;
  place-items: center;
  width: 14px;
  color: transparent;
  cursor: grab;
  transition: color 0.18s var(--ease);
}

.grip svg {
  width: 10px;
  height: 16px;
  fill: currentColor;
}

.slot:hover .grip,
.slot:focus-within .grip {
  color: var(--text-faint);
}

.grip:active {
  cursor: grabbing;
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
</style>
