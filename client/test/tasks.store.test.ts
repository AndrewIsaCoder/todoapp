import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Task } from '@/types'

/**
 * Mock-ul stratului de API — testăm logica din store, nu rețeaua.
 * `vi.hoisted` este necesar pentru că `vi.mock` este ridicat deasupra importurilor.
 */
const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn()
}))

vi.mock('@/lib/api', () => ({
  api: apiMock,
  ApiError: class ApiError extends Error {}
}))

import { useTasksStore } from '@/stores/tasks'

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    projectId: 'p1',
    title: 'Sarcină',
    notes: '',
    priority: 'Medium',
    completed: false,
    dueDate: null,
    position: 1000,
    createdBy: 'u1',
    completedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    assignee: null,
    labels: [],
    commentCount: 0,
    estimateMinutes: null,
    trackedSeconds: 0,
    timerStartedAt: null,
    timerUserId: null,
    subtaskCount: 0,
    subtaskDone: 0,
    ...overrides
  }
}

/** Data locală de peste `offsetDays` zile, ca AAAA-LL-ZZ. */
const iso = (offsetDays: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

describe('store-ul de sarcini', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('sortează sarcinile după poziție, nu după ordinea din răspuns', () => {
    const store = useTasksStore()
    store.tasks = [
      makeTask({ title: 'C', position: 3000 }),
      makeTask({ title: 'A', position: 1000 }),
      makeTask({ title: 'B', position: 2000 })
    ]

    expect(store.ordered.map((task) => task.title)).toEqual(['A', 'B', 'C'])
  })

  it('filtrează după status, prioritate și text', () => {
    const store = useTasksStore()
    store.tasks = [
      makeTask({ title: 'Scrie raportul', priority: 'High', position: 1000 }),
      makeTask({ title: 'Trimite emailul', priority: 'Low', completed: true, position: 2000 }),
      makeTask({ title: 'Scrie testele', priority: 'High', position: 3000 })
    ]

    store.filters.status = 'active'
    expect(store.visible).toHaveLength(2)

    store.filters.priority = 'High'
    expect(store.visible).toHaveLength(2)

    store.filters.search = 'testele'
    expect(store.visible.map((task) => task.title)).toEqual(['Scrie testele'])

    store.resetFilters()
    expect(store.visible).toHaveLength(3)
  })

  it('ordonează după prioritate și după termen la cerere', () => {
    const store = useTasksStore()
    store.tasks = [
      makeTask({ title: 'Medie', priority: 'Medium', position: 1000, dueDate: iso(5) }),
      makeTask({ title: 'Scăzută', priority: 'Low', position: 2000, dueDate: iso(1) }),
      makeTask({ title: 'Ridicată', priority: 'High', position: 3000, dueDate: null })
    ]

    store.filters.sort = 'priority'
    expect(store.visible.map((task) => task.title)).toEqual(['Ridicată', 'Medie', 'Scăzută'])

    store.filters.sort = 'due'
    // Sarcinile fără termen ajung la final.
    expect(store.visible.map((task) => task.title)).toEqual(['Scăzută', 'Medie', 'Ridicată'])
  })

  it('calculează statisticile, inclusiv sarcinile întârziate', () => {
    const store = useTasksStore()
    store.tasks = [
      makeTask({ completed: true }),
      makeTask({ dueDate: iso(-2) }),
      makeTask({ dueDate: iso(3) }),
      makeTask({ dueDate: iso(-5), completed: true })
    ]

    expect(store.stats.total).toBe(4)
    expect(store.stats.done).toBe(2)
    expect(store.stats.open).toBe(2)
    expect(store.stats.overdue).toBe(1)
    expect(store.stats.progress).toBe(50)
  })

  it('adaugă optimist o sarcină și o înlocuiește cu răspunsul serverului', async () => {
    const store = useTasksStore()
    store.projectId = 'p1'

    const serverTask = makeTask({ id: 'real-1', title: 'Sarcină nouă' })
    let resolveRequest: (value: unknown) => void = () => {}
    apiMock.post.mockReturnValue(new Promise((resolve) => (resolveRequest = resolve)))

    const pending = store.create({ title: 'Sarcină nouă' })

    // Înainte de răspuns, sarcina este deja în listă.
    expect(store.tasks).toHaveLength(1)
    expect(store.tasks[0].id).toMatch(/^temp-/)

    resolveRequest({ task: serverTask })
    await pending

    expect(store.tasks).toHaveLength(1)
    expect(store.tasks[0].id).toBe('real-1')
  })

  it('scoate sarcina optimistă dacă serverul respinge cererea', async () => {
    const store = useTasksStore()
    store.projectId = 'p1'
    apiMock.post.mockRejectedValue(new Error('fără rețea'))

    await expect(store.create({ title: 'Eșuează' })).rejects.toThrow()
    expect(store.tasks).toHaveLength(0)
  })

  it('revine la starea anterioară dacă modificarea eșuează', async () => {
    const store = useTasksStore()
    const task = makeTask({ title: 'Inițial', completed: false })
    store.tasks = [task]

    apiMock.patch.mockRejectedValue(new Error('server indisponibil'))

    await expect(store.toggle(task)).rejects.toThrow()
    expect(store.tasks[0].completed).toBe(false)
  })

  it('readaugă sarcina dacă ștergerea eșuează', async () => {
    const store = useTasksStore()
    const task = makeTask({ title: 'De șters' })
    store.tasks = [task]

    apiMock.delete.mockRejectedValue(new Error('server indisponibil'))

    await expect(store.remove(task.id)).rejects.toThrow()
    expect(store.tasks).toHaveLength(1)
  })

  it('aplică evenimentele primite prin WebSocket', () => {
    const store = useTasksStore()
    const task = makeTask({ id: 't1', title: 'Original' })
    store.tasks = [task]

    store.applyRealtime('task.updated', { task: { ...task, title: 'Modificat de coleg' } })
    expect(store.tasks[0].title).toBe('Modificat de coleg')

    store.applyRealtime('task.created', { task: makeTask({ id: 't2', title: 'Nouă' }) })
    expect(store.tasks).toHaveLength(2)

    store.applyRealtime('task.deleted', { taskId: 't1' })
    expect(store.tasks.map((item) => item.id)).toEqual(['t2'])
  })
})
