<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppAvatar from '@/components/AppAvatar.vue'
import { api, ApiError } from '@/lib/api'
import { formatClock, formatDuration, formatRelativeTime, isOverdue, PRIORITY_LABELS } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useTasksStore } from '@/stores/tasks'
import { useTimerStore } from '@/stores/timer'
import { useUiStore } from '@/stores/ui'
import type { Priority, ProjectColor, Subtask, Task } from '@/types'

const props = defineProps<{ taskId: string }>()
const emit = defineEmits<{ close: [] }>()

const tasks = useTasksStore()
const projects = useProjectsStore()
const auth = useAuthStore()
const timer = useTimerStore()
const ui = useUiStore()

const task = computed<Task | undefined>(() => tasks.tasks.find((item) => item.id === props.taskId))
const canEdit = computed(() => projects.canEdit)
const comments = computed(() => tasks.comments[props.taskId] ?? [])

const notes = ref('')
const commentDraft = ref('')
const newLabel = ref('')
const showLabelInput = ref(false)
const labelInput = ref<HTMLInputElement | null>(null)
const savingNotes = ref(false)

const subtasks = ref<Subtask[]>([])
const subtaskDraft = ref('')

watch(
  () => props.taskId,
  async (id) => {
    notes.value = task.value?.notes ?? ''
    commentDraft.value = ''
    subtasks.value = []
    if (id) {
      try {
        await Promise.all([tasks.loadComments(id), loadSubtasks(id)])
      } catch {
        /* comentariile și pașii se pot încărca mai târziu */
      }
    }
  },
  { immediate: true }
)

/* ---------------------------------------------------------------
   Pașii sarcinii
--------------------------------------------------------------- */
async function loadSubtasks(id: string) {
  const data = await api.get<{ subtasks: Subtask[] }>(`/api/tasks/${id}/subtasks`)
  subtasks.value = data.subtasks
}

const subtaskProgress = computed(() => {
  const done = subtasks.value.filter((item) => item.done).length
  return { done, total: subtasks.value.length }
})

/** Ține la zi și contoarele din rândul sarcinii, fără să reîncarce lista. */
function syncCounts() {
  if (!task.value) return
  tasks.upsert({
    ...task.value,
    subtaskCount: subtasks.value.length,
    subtaskDone: subtasks.value.filter((item) => item.done).length
  })
}

async function addSubtask() {
  const title = subtaskDraft.value.trim()
  if (!title) return

  subtaskDraft.value = ''
  try {
    const data = await api.post<{ subtasks: Subtask[] }>(`/api/tasks/${props.taskId}/subtasks`, {
      title
    })
    subtasks.value = data.subtasks
    syncCounts()
  } catch (error) {
    subtaskDraft.value = title
    ui.error(error instanceof ApiError ? error.message : 'Pasul nu a putut fi adăugat')
  }
}

async function toggleSubtask(subtask: Subtask) {
  const previous = subtask.done
  subtask.done = !previous

  try {
    const data = await api.patch<{ subtasks: Subtask[] }>(`/api/subtasks/${subtask.id}`, {
      done: subtask.done
    })
    subtasks.value = data.subtasks
    syncCounts()
  } catch {
    subtask.done = previous
    ui.error('Pasul nu a putut fi actualizat')
  }
}

async function removeSubtask(subtask: Subtask) {
  try {
    const data = await api.delete<{ subtasks: Subtask[] }>(`/api/subtasks/${subtask.id}`)
    subtasks.value = data.subtasks
    syncCounts()
  } catch {
    ui.error('Pasul nu a putut fi șters')
  }
}

/* ---------------------------------------------------------------
   Cronometrul sarcinii

   Este independent de pomodoro: măsoară exact cât stai pe sarcina asta.
--------------------------------------------------------------- */
const running = computed(() => Boolean(task.value?.timerStartedAt))

/** Secundele scurse de la pornire, actualizate din ceasul global. */
const elapsed = computed(() => {
  if (!task.value?.timerStartedAt) return 0
  return Math.max(0, Math.round((timer.now - new Date(task.value.timerStartedAt).getTime()) / 1000))
})

const trackedTotal = computed(() => (task.value?.trackedSeconds ?? 0) + elapsed.value)

async function toggleStopwatch() {
  const action = running.value ? 'stop' : 'start'
  const measured = elapsed.value

  try {
    const data = await api.post<{ task: Task }>(`/api/tasks/${props.taskId}/timer/${action}`)
    tasks.upsert(data.task)
    if (action === 'stop' && measured >= 60) ui.success('Timpul a fost adăugat la sarcină')
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Cronometrul nu a putut fi pornit')
  }
}

watch(
  () => task.value?.notes,
  (value) => {
    // Nu suprascriem ce scrie utilizatorul chiar acum.
    if (!savingNotes.value && document.activeElement?.id !== 'task-notes') {
      notes.value = value ?? ''
    }
  }
)

/** Escape închide panoul, dar mai întâi scoate focusul dintr-un câmp de editare. */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    target.blur()
    return
  }

  emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

async function apply(changes: Parameters<typeof tasks.update>[1], message?: string) {
  try {
    await tasks.update(props.taskId, changes)
    if (message) ui.success(message)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Modificarea nu a fost salvată')
  }
}

async function saveNotes() {
  if (!task.value || notes.value === task.value.notes) return
  savingNotes.value = true
  await apply({ notes: notes.value })
  savingNotes.value = false
}

function toggleLabel(labelId: string) {
  if (!task.value) return
  const current = task.value.labels.map((label) => label.id)
  const next = current.includes(labelId)
    ? current.filter((id) => id !== labelId)
    : [...current, labelId]

  apply({ labelIds: next })
}

async function createLabel() {
  const name = newLabel.value.trim()
  if (!name) return

  const colors: ProjectColor[] = ['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']
  const color = colors[tasks.labels.length % colors.length]

  try {
    const label = await tasks.createLabel(name, color)
    newLabel.value = ''
    showLabelInput.value = false
    if (label) toggleLabel(label.id)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Eticheta nu a putut fi creată')
  }
}

async function openLabelInput() {
  showLabelInput.value = true
  await nextTick()
  labelInput.value?.focus()
}

async function submitComment() {
  const body = commentDraft.value.trim()
  if (!body) return

  commentDraft.value = ''
  try {
    await tasks.addComment(props.taskId, body)
  } catch (error) {
    commentDraft.value = body
    ui.error(error instanceof ApiError ? error.message : 'Comentariul nu a putut fi trimis')
  }
}

async function removeTask() {
  if (!task.value) return
  const title = task.value.title
  emit('close')

  try {
    await tasks.remove(props.taskId)
    ui.notify(`„${title}” a fost ștearsă`)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Sarcina nu a putut fi ștearsă')
  }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <aside class="panel" role="dialog" aria-label="Detaliile sarcinii">
      <template v-if="task">
        <header class="panel__head">
          <button
            type="button"
            class="check"
            :class="{ 'check--done': task.completed }"
            :disabled="!canEdit"
            :aria-label="task.completed ? 'Reactivează' : 'Finalizează'"
            @click="apply({ completed: !task.completed })"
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

          <span class="panel__status">{{ task.completed ? 'Finalizată' : 'În lucru' }}</span>

          <button type="button" class="panel__close" title="Închide (Esc)" @click="emit('close')">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
          </button>
        </header>

        <textarea
          class="panel__title"
          :value="task.title"
          :readonly="!canEdit"
          rows="2"
          maxlength="200"
          aria-label="Denumirea sarcinii"
          @change="apply({ title: ($event.target as HTMLTextAreaElement).value.trim() || task.title })"
        />

        <dl class="props">
          <div class="props__row">
            <dt>Prioritate</dt>
            <dd>
              <select
                class="control"
                :value="task.priority"
                :disabled="!canEdit"
                @change="apply({ priority: ($event.target as HTMLSelectElement).value as Priority })"
              >
                <option v-for="(label, value) in PRIORITY_LABELS" :key="value" :value="value">
                  {{ label }}
                </option>
              </select>
            </dd>
          </div>

          <div class="props__row">
            <dt>Termen</dt>
            <dd>
              <input
                type="date"
                class="control"
                :class="{ 'control--alert': isOverdue(task.dueDate, task.completed) }"
                :value="task.dueDate ?? ''"
                :disabled="!canEdit"
                @change="apply({ dueDate: ($event.target as HTMLInputElement).value || null })"
              />
            </dd>
          </div>

          <div class="props__row">
            <dt>Responsabil</dt>
            <dd>
              <select
                class="control"
                :value="task.assignee?.id ?? ''"
                :disabled="!canEdit"
                @change="apply({ assigneeId: ($event.target as HTMLSelectElement).value || null })"
              >
                <option value="">Nimeni</option>
                <option v-for="member in projects.members" :key="member.id" :value="member.id">
                  {{ member.name }}
                </option>
              </select>
            </dd>
          </div>

          <div class="props__row">
            <dt>Estimare</dt>
            <dd>
              <input
                type="number"
                class="control"
                min="0"
                max="10000"
                step="15"
                placeholder="minute"
                :value="task.estimateMinutes ?? ''"
                :disabled="!canEdit"
                @change="
                  apply({
                    estimateMinutes: ($event.target as HTMLInputElement).value
                      ? Number(($event.target as HTMLInputElement).value)
                      : null
                  })
                "
              />
            </dd>
          </div>
        </dl>

        <section class="section">
          <h2 class="section__title">
            Timp lucrat
            <span class="section__count numeric">{{ formatDuration(trackedTotal) }}</span>
          </h2>

          <div class="time">
            <div class="time__clock">
              <p class="time__value numeric">{{ formatClock(running ? elapsed : 0) }}</p>
              <p class="time__hint">
                <template v-if="running">cronometru pornit</template>
                <template v-else-if="task.estimateMinutes">
                  din {{ task.estimateMinutes }} minute estimate
                </template>
                <template v-else>niciun cronometru pornit</template>
              </p>
            </div>

            <div class="time__actions">
              <button
                type="button"
                class="btn"
                :class="running ? 'btn--outline' : 'btn--primary'"
                :disabled="!canEdit"
                @click="toggleStopwatch"
              >
                {{ running ? 'Oprește' : 'Pornește cronometrul' }}
              </button>
              <button
                type="button"
                class="btn btn--ghost"
                title="Deschide ceasul de concentrare pe această sarcină"
                @click="timer.focusOn(task)"
              >
                Sesiune de focus
              </button>
            </div>
          </div>

          <div v-if="task.estimateMinutes" class="estimate">
            <span
              class="estimate__fill"
              :class="{ 'estimate__fill--over': trackedTotal > task.estimateMinutes * 60 }"
              :style="{ width: `${Math.min(100, (trackedTotal / (task.estimateMinutes * 60)) * 100)}%` }"
            />
          </div>
        </section>

        <section class="section">
          <h2 class="section__title">
            Pași
            <span v-if="subtaskProgress.total" class="section__count numeric">
              {{ subtaskProgress.done }}/{{ subtaskProgress.total }}
            </span>
          </h2>

          <ul v-if="subtasks.length" class="steps">
            <li v-for="subtask in subtasks" :key="subtask.id" class="steps__item">
              <button
                type="button"
                class="steps__check"
                :class="{ 'steps__check--done': subtask.done }"
                :disabled="!canEdit"
                :aria-pressed="subtask.done"
                @click="toggleSubtask(subtask)"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M4 8.4l2.6 2.6L12 5.6"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </button>

              <span class="steps__title" :class="{ 'steps__title--done': subtask.done }">
                {{ subtask.title }}
              </span>

              <button
                v-if="canEdit"
                type="button"
                class="steps__remove"
                title="Șterge pasul"
                @click="removeSubtask(subtask)"
              >
                ×
              </button>
            </li>
          </ul>

          <p v-else class="empty">Niciun pas încă.</p>

          <form v-if="canEdit" class="steps__form" @submit.prevent="addSubtask">
            <input
              v-model="subtaskDraft"
              class="steps__input"
              maxlength="140"
              placeholder="Adaugă un pas…"
              aria-label="Pas nou"
            />
            <button type="submit" class="btn btn--ghost" :disabled="!subtaskDraft.trim()">
              Adaugă
            </button>
          </form>
        </section>

        <section class="section">
          <h2 class="section__title">Etichete</h2>
          <div class="labels">
            <button
              v-for="label in tasks.labels"
              :key="label.id"
              type="button"
              class="chip"
              :class="{ 'chip--on': task.labels.some((item) => item.id === label.id) }"
              :disabled="!canEdit"
              @click="toggleLabel(label.id)"
            >
              <span class="chip__dot" :style="{ background: `var(--color-${label.color})` }" />
              {{ label.name }}
            </button>

            <form v-if="showLabelInput" class="chip chip--input" @submit.prevent="createLabel">
              <input
                ref="labelInput"
                v-model="newLabel"
                maxlength="30"
                placeholder="etichetă nouă"
                @blur="showLabelInput = false"
                @keydown.enter.prevent="createLabel"
                @keydown.esc="showLabelInput = false"
              />
            </form>
            <button
              v-else-if="canEdit"
              type="button"
              class="chip chip--add"
              @click="openLabelInput"
            >
              + Etichetă
            </button>
          </div>
        </section>

        <section class="section">
          <h2 class="section__title">Notițe</h2>
          <textarea
            id="task-notes"
            v-model="notes"
            class="notes"
            rows="4"
            maxlength="5000"
            :readonly="!canEdit"
            placeholder="Detalii, link-uri, pași de urmat…"
            @blur="saveNotes"
          />
        </section>

        <section class="section">
          <h2 class="section__title">
            Comentarii
            <span v-if="comments.length" class="section__count">{{ comments.length }}</span>
          </h2>

          <ul v-if="comments.length" class="comments">
            <li v-for="comment in comments" :key="comment.id" class="comment">
              <AppAvatar :name="comment.author.name" :hue="comment.author.avatarHue" :size="22" />
              <div class="comment__body">
                <p class="comment__meta">
                  <strong>{{ comment.author.name }}</strong>
                  <span>{{ formatRelativeTime(comment.createdAt) }}</span>
                </p>
                <p class="comment__text">{{ comment.body }}</p>
              </div>
            </li>
          </ul>
          <p v-else class="empty">Niciun comentariu încă.</p>

          <form v-if="canEdit" class="comment-form" @submit.prevent="submitComment">
            <AppAvatar :name="auth.user?.name ?? ''" :hue="auth.user?.avatarHue ?? 0" :size="22" />
            <input
              v-model="commentDraft"
              class="comment-form__input"
              placeholder="Scrie un comentariu…"
              maxlength="2000"
              aria-label="Comentariu nou"
              @keydown.enter.prevent="submitComment"
            />
            <button type="submit" class="btn btn--ghost" :disabled="!commentDraft.trim()">
              Trimite
            </button>
          </form>
        </section>

        <footer class="panel__foot">
          <p class="panel__timestamps">
            Creată {{ formatRelativeTime(task.createdAt) }}
            <template v-if="task.completedAt">
              · finalizată {{ formatRelativeTime(task.completedAt) }}
            </template>
          </p>
          <button v-if="canEdit" type="button" class="btn btn--danger" @click="removeTask">
            Șterge sarcina
          </button>
        </footer>
      </template>

      <p v-else class="empty">Sarcina nu mai există.</p>
    </aside>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(0, 0, 0, 0.28);
  display: flex;
  justify-content: flex-end;
}

.panel {
  width: min(440px, 100%);
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2.5);
  padding: calc(var(--step) * 3);
  background: var(--bg);
  border-left: 1px solid var(--border);
  box-shadow: var(--shadow-lifted);
  animation: slide-in 0.22s var(--ease);
}

@keyframes slide-in {
  from {
    transform: translateX(16px);
    opacity: 0;
  }
}

.panel__head {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.check {
  width: 20px;
  height: 20px;
  display: grid;
  place-items: center;
  border: 1.5px solid var(--border-strong);
  border-radius: 50%;
  color: transparent;
  transition: all 0.18s var(--ease);
}

.check svg {
  width: 12px;
  height: 12px;
}

.check:not(:disabled):hover {
  border-color: var(--text-soft);
  color: var(--text-faint);
}

.check--done {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.panel__status {
  flex: 1;
  color: var(--text-faint);
  font-size: 12px;
}

.panel__close {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
}

.panel__close svg {
  width: 14px;
  height: 14px;
}

.panel__close:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.panel__title {
  width: 100%;
  padding: 0;
  background: none;
  border: none;
  resize: none;
  font-size: 19px;
  font-weight: 500;
  line-height: 1.4;
  letter-spacing: -0.01em;
}

.panel__title:focus {
  outline: none;
}

.props {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.props__row {
  display: grid;
  grid-template-columns: 96px 1fr;
  align-items: center;
  gap: var(--step);
}

.props__row dt {
  color: var(--text-faint);
  font-size: 12px;
}

.control {
  width: 100%;
  padding: 5px 8px;
  background: none;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--text);
  font-size: 13px;
  transition: border-color 0.18s var(--ease), background-color 0.18s var(--ease);
}

.control:not(:disabled):hover {
  background: var(--surface);
  border-color: var(--border);
}

.control:disabled {
  color: var(--text-soft);
}

.control--alert {
  color: var(--danger);
}

.section__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: var(--step);
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.section__count {
  color: var(--text-faint);
  letter-spacing: 0;
}

.labels {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--text-soft);
  font-size: 12px;
  transition: all 0.18s var(--ease);
}

.chip:not(:disabled):hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.chip--on {
  background: var(--surface);
  border-color: var(--text-soft);
  color: var(--text);
}

.chip__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.chip--add {
  border-style: dashed;
  color: var(--text-faint);
}

.chip--input input {
  width: 100px;
  background: none;
  border: none;
  font-size: 12px;
}

.chip--input input:focus {
  outline: none;
}

.notes {
  width: 100%;
  padding: var(--step) calc(var(--step) * 1.5);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  resize: vertical;
  font-size: 13px;
  line-height: 1.6;
}

.notes:focus {
  outline: none;
  border-color: var(--border-strong);
}

.comments {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
  margin-bottom: calc(var(--step) * 1.5);
}

.comment {
  display: flex;
  gap: var(--step);
}

.comment__body {
  min-width: 0;
}

.comment__meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}

.comment__meta strong {
  font-weight: 500;
}

.comment__meta span {
  color: var(--text-faint);
  font-size: 11px;
}

.comment__text {
  font-size: 13px;
  line-height: 1.55;
  word-break: break-word;
  white-space: pre-wrap;
}

.comment-form {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 4px 4px 4px var(--step);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}

.comment-form__input {
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  font-size: 13px;
}

.comment-form__input:focus {
  outline: none;
}

.empty {
  color: var(--text-faint);
  font-size: 13px;
}

.panel__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  margin-top: auto;
  padding-top: calc(var(--step) * 2);
  border-top: 1px solid var(--border);
}

.panel__timestamps {
  color: var(--text-faint);
  font-size: 11px;
}

/* Timp lucrat */
.time {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  flex-wrap: wrap;
}

.time__value {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.time__hint {
  color: var(--text-faint);
  font-size: 12px;
}

.time__actions {
  display: flex;
  gap: 4px;
}

.estimate {
  height: 4px;
  margin-top: var(--step);
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.estimate__fill {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.3s var(--ease);
}

.estimate__fill--over {
  background: var(--warn);
}

/* Pași */
.steps {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin-bottom: 6px;
}

.steps__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 4px 2px;
  border-radius: var(--radius-sm);
}

.steps__item:hover {
  background: var(--surface-hover);
}

.steps__check {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border: 1.5px solid var(--border-strong);
  border-radius: 4px;
  color: transparent;
  transition: all 0.18s var(--ease);
}

.steps__check svg {
  width: 11px;
  height: 11px;
}

.steps__check--done {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-contrast);
}

.steps__title {
  flex: 1;
  font-size: 13px;
}

.steps__title--done {
  color: var(--text-faint);
  text-decoration: line-through;
}

.steps__remove {
  color: var(--text-faint);
  font-size: 16px;
  line-height: 1;
  opacity: 0;
}

.steps__item:hover .steps__remove {
  opacity: 1;
}

.steps__remove:hover {
  color: var(--danger);
}

.steps__form {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 4px 6px;
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
}

.steps__input {
  flex: 1;
  min-width: 0;
  background: none;
  border: none;
  font-size: 13px;
}

.steps__input:focus {
  outline: none;
}
</style>
