import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import { api } from '@/lib/api'
import { todayIso } from '@/lib/format'
import type { Comment, Label, Priority, ProjectColor, Task } from '@/types'

export type StatusFilter = 'all' | 'active' | 'completed'
export type PriorityFilter = 'all' | Priority

interface CreatePayload {
  title: string
  priority?: Priority
  dueDate?: string | null
  assigneeId?: string | null
  labelIds?: string[]
}

/** Modificările trimise spre API: câmpurile scalare ale sarcinii + relațiile ca id-uri. */
export type TaskChanges = Partial<Omit<Task, 'assignee' | 'labels'>> & {
  assigneeId?: string | null
  labelIds?: string[]
}

const PRIORITY_WEIGHT: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 }

export const useTasksStore = defineStore('tasks', () => {
  const tasks = ref<Task[]>([])
  const labels = ref<Label[]>([])
  const comments = reactive<Record<string, Comment[]>>({})
  const loading = ref(false)
  const projectId = ref<string | null>(null)

  /**
   * Câte modificări sunt trimise chiar acum spre server. Cât timp este peste
   * zero, interogarea periodică nu suprascrie starea locală optimistă.
   */
  const pendingWrites = ref(0)

  /** Marchează o operație de scriere cât timp este în desfășurare. */
  async function tracked<T>(operation: () => Promise<T>): Promise<T> {
    pendingWrites.value += 1
    try {
      return await operation()
    } finally {
      pendingWrites.value -= 1
    }
  }

  const filters = reactive({
    status: 'all' as StatusFilter,
    priority: 'all' as PriorityFilter,
    assigneeId: 'all' as string,
    labelId: 'all' as string,
    search: '',
    sort: 'manual' as 'manual' | 'priority' | 'due'
  })

  const ordered = computed(() => [...tasks.value].sort((a, b) => a.position - b.position))

  const visible = computed(() => {
    const term = filters.search.trim().toLowerCase()

    const filtered = ordered.value.filter((task) => {
      if (filters.status === 'active' && task.completed) return false
      if (filters.status === 'completed' && !task.completed) return false
      if (filters.priority !== 'all' && task.priority !== filters.priority) return false
      if (filters.assigneeId !== 'all') {
        if (filters.assigneeId === 'none' && task.assignee) return false
        if (filters.assigneeId !== 'none' && task.assignee?.id !== filters.assigneeId) return false
      }
      if (filters.labelId !== 'all' && !task.labels.some((label) => label.id === filters.labelId)) {
        return false
      }
      if (term && !`${task.title} ${task.notes}`.toLowerCase().includes(term)) return false
      return true
    })

    if (filters.sort === 'priority') {
      return filtered.sort(
        (a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || a.position - b.position
      )
    }

    if (filters.sort === 'due') {
      return filtered.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return a.position - b.position
        if (!a.dueDate) return 1
        if (!b.dueDate) return -1
        return a.dueDate.localeCompare(b.dueDate)
      })
    }

    return filtered
  })

  const stats = computed(() => {
    const total = tasks.value.length
    const done = tasks.value.filter((task) => task.completed).length
    const overdue = tasks.value.filter(
      (task) => !task.completed && task.dueDate && task.dueDate < todayIso()
    ).length

    return {
      total,
      done,
      open: total - done,
      overdue,
      progress: total === 0 ? 0 : Math.round((done / total) * 100)
    }
  })

  const isFiltered = computed(
    () =>
      filters.status !== 'all' ||
      filters.priority !== 'all' ||
      filters.assigneeId !== 'all' ||
      filters.labelId !== 'all' ||
      filters.search.trim() !== ''
  )

  function resetFilters() {
    filters.status = 'all'
    filters.priority = 'all'
    filters.assigneeId = 'all'
    filters.labelId = 'all'
    filters.search = ''
    filters.sort = 'manual'
  }

  async function load(id: string) {
    projectId.value = id
    loading.value = true
    try {
      const data = await api.get<{ tasks: Task[]; labels: Label[] }>(`/api/projects/${id}/tasks`)
      tasks.value = data.tasks
      labels.value = data.labels
    } finally {
      loading.value = false
    }
  }

  /* ---------------------------------------------------------------
     Actualizări optimiste: schimbăm întâi local, apoi confirmăm cu serverul.
  --------------------------------------------------------------- */
  function upsert(task: Task) {
    const index = tasks.value.findIndex((item) => item.id === task.id)
    if (index === -1) tasks.value.push(task)
    else tasks.value[index] = task
  }

  function drop(taskId: string) {
    tasks.value = tasks.value.filter((task) => task.id !== taskId)
  }

  async function create(payload: CreatePayload) {
    const id = projectId.value
    if (!id) return

    const optimistic: Task = {
      id: `temp-${Date.now()}`,
      projectId: id,
      title: payload.title,
      notes: '',
      priority: payload.priority ?? 'Medium',
      completed: false,
      dueDate: payload.dueDate ?? null,
      position: Math.max(0, ...tasks.value.map((task) => task.position)) + 1000,
      createdBy: '',
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      assignee: null,
      labels: labels.value.filter((label) => payload.labelIds?.includes(label.id)),
      commentCount: 0,
      estimateMinutes: null,
      trackedSeconds: 0,
      timerStartedAt: null,
      timerUserId: null,
      subtaskCount: 0,
      subtaskDone: 0
    }

    tasks.value.push(optimistic)

    try {
      const data = await tracked(() =>
        api.post<{ task: Task }>(`/api/projects/${id}/tasks`, payload)
      )

      // Înlocuim rândul optimist pe loc, ca lista să nu sară.
      const index = tasks.value.findIndex((task) => task.id === optimistic.id)
      if (index === -1) upsert(data.task)
      else tasks.value[index] = data.task

      return data.task
    } catch (error) {
      drop(optimistic.id)
      throw error
    }
  }

  async function update(taskId: string, changes: TaskChanges) {
    const previous = tasks.value.find((task) => task.id === taskId)
    if (!previous) return

    const optimistic = { ...previous, ...changes } as Task
    if (changes.labelIds) {
      optimistic.labels = labels.value.filter((label) => changes.labelIds?.includes(label.id))
    }
    if (changes.assigneeId !== undefined) {
      const member = changes.assigneeId
      optimistic.assignee = member ? (previous.assignee?.id === member ? previous.assignee : null) : null
    }
    upsert(optimistic)

    try {
      const body: Record<string, unknown> = { ...changes }

      const data = await tracked(() => api.patch<{ task: Task }>(`/api/tasks/${taskId}`, body))
      upsert(data.task)
      return data.task
    } catch (error) {
      upsert(previous)
      throw error
    }
  }

  const toggle = (task: Task) => update(task.id, { completed: !task.completed })

  async function remove(taskId: string) {
    const previous = tasks.value.find((task) => task.id === taskId)
    drop(taskId)

    try {
      await tracked(() => api.delete(`/api/tasks/${taskId}`))
    } catch (error) {
      if (previous) upsert(previous)
      throw error
    }
  }

  /**
   * Mută o sarcină pe poziția `index` din lista vizibilă.
   * Local calculăm imediat poziția fracționară, apoi cerem serverului confirmarea.
   */
  async function move(taskId: string, targetIndex: number) {
    const list = ordered.value.filter((task) => task.id !== taskId)
    const before = list[targetIndex] ?? null
    const after = targetIndex > 0 ? list[targetIndex - 1] : null

    const task = tasks.value.find((item) => item.id === taskId)
    if (!task) return

    const previousPosition = task.position
    task.position = computePosition(after?.position ?? null, before?.position ?? null)

    try {
      const data = await tracked(() =>
        api.post<{ tasks: Task[] }>(`/api/tasks/${taskId}/move`, {
          afterTaskId: after?.id ?? null,
          beforeTaskId: before?.id ?? null
        })
      )
      tasks.value = data.tasks
    } catch (error) {
      task.position = previousPosition
      throw error
    }
  }

  function computePosition(after: number | null, before: number | null) {
    if (after !== null && before !== null) return (after + before) / 2
    if (after !== null) return after + 1000
    if (before !== null) return before - 1000
    return 1000
  }

  /* --- Etichete --- */
  async function createLabel(name: string, color: ProjectColor = 'slate') {
    if (!projectId.value) return
    const data = await api.post<{ label: Label }>(`/api/projects/${projectId.value}/labels`, {
      name,
      color
    })
    labels.value.push(data.label)
    return data.label
  }

  async function deleteLabel(labelId: string) {
    if (!projectId.value) return
    await api.delete(`/api/projects/${projectId.value}/labels/${labelId}`)
    labels.value = labels.value.filter((label) => label.id !== labelId)
    for (const task of tasks.value) {
      task.labels = task.labels.filter((label) => label.id !== labelId)
    }
  }

  /* --- Comentarii --- */
  async function loadComments(taskId: string) {
    const data = await api.get<{ comments: Comment[] }>(`/api/tasks/${taskId}/comments`)
    comments[taskId] = data.comments
    return data.comments
  }

  async function addComment(taskId: string, body: string) {
    const data = await tracked(() =>
      api.post<{ comments: Comment[] }>(`/api/tasks/${taskId}/comments`, { body })
    )
    comments[taskId] = data.comments

    const task = tasks.value.find((item) => item.id === taskId)
    if (task) task.commentCount = data.comments.length
  }

  /** Aplică un eveniment primit prin WebSocket. */
  function applyRealtime(type: string, payload: Record<string, unknown>) {
    if (type === 'task.created' || type === 'task.updated') {
      upsert(payload.task as Task)
    }
    if (type === 'task.deleted') {
      drop(payload.taskId as string)
    }
    if (type === 'tasks.reordered') {
      tasks.value = payload.tasks as Task[]
    }
    if (type === 'labels.changed') {
      labels.value = payload.labels as Label[]
    }
    if (type === 'comments.changed') {
      const taskId = payload.taskId as string
      comments[taskId] = payload.comments as Comment[]
      const task = tasks.value.find((item) => item.id === taskId)
      if (task) task.commentCount = (payload.comments as Comment[]).length
    }
  }

  function reset() {
    tasks.value = []
    labels.value = []
    projectId.value = null
    resetFilters()
  }

  return {
    tasks,
    labels,
    comments,
    loading,
    projectId,
    pendingWrites,
    filters,
    ordered,
    visible,
    stats,
    isFiltered,
    load,
    create,
    update,
    toggle,
    remove,
    move,
    upsert,
    drop,
    createLabel,
    deleteLabel,
    loadComments,
    addComment,
    applyRealtime,
    resetFilters,
    reset
  }
})
