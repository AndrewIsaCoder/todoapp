import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '@/lib/api'
import { todayIso } from '@/lib/format'
import type { Agenda, DayStat, Overview, Task } from '@/types'

/**
 * Datele care nu aparțin unui singur proiect: panoul de start, agenda zilei,
 * calendarul și statisticile.
 *
 * Ziua curentă este trimisă mereu de aici, în fusul orar al browserului —
 * serverul nu are cum să îl ghicească.
 */
export const useWorkspaceStore = defineStore('workspace', () => {
  const overview = ref<Overview | null>(null)
  const agenda = ref<Agenda | null>(null)
  const calendarTasks = ref<Task[]>([])
  const series = ref<DayStat[]>([])
  const seriesTotals = ref({ completed: 0, focusSeconds: 0, sessions: 0 })
  const streak = ref(0)

  const loading = ref(false)
  const loadedAt = ref<string | null>(null)

  /** Sarcinile din agendă, în ordinea în care apar în pagină. */
  const agendaGroups = computed(() => {
    const plan = agenda.value
    if (!plan) return []

    return [
      { key: 'overdue', title: 'Întârziate', tone: 'danger', tasks: plan.overdue },
      { key: 'today', title: 'Azi', tone: 'accent', tasks: plan.today },
      { key: 'tomorrow', title: 'Mâine', tone: 'plain', tasks: plan.tomorrow },
      { key: 'week', title: 'Săptămâna asta', tone: 'plain', tasks: plan.week },
      { key: 'unscheduled', title: 'Fără termen', tone: 'plain', tasks: plan.unscheduled }
    ].filter((group) => group.tasks.length > 0)
  })

  const totalPlanned = computed(() =>
    agendaGroups.value.reduce((sum, group) => sum + group.tasks.length, 0)
  )

  async function fetchOverview() {
    loading.value = true
    try {
      overview.value = await api.get<Overview>(`/api/me/overview?today=${todayIso()}`)
      loadedAt.value = new Date().toISOString()
    } finally {
      loading.value = false
    }
  }

  async function fetchAgenda() {
    loading.value = true
    try {
      agenda.value = await api.get<Agenda>(`/api/me/agenda?today=${todayIso()}`)
    } finally {
      loading.value = false
    }
  }

  async function fetchCalendar(from: string, to: string) {
    const data = await api.get<{ tasks: Task[] }>(`/api/me/calendar?from=${from}&to=${to}`)
    calendarTasks.value = data.tasks
  }

  async function fetchStats(days = 30) {
    const data = await api.get<{
      series: DayStat[]
      streak: number
      totals: { completed: number; focusSeconds: number; sessions: number }
    }>(`/api/me/stats?days=${days}&today=${todayIso()}`)

    series.value = data.series
    streak.value = data.streak
    seriesTotals.value = data.totals
  }

  /* ---------------------------------------------------------------
     Modificări din paginile personale
  --------------------------------------------------------------- */

  /** Toate listele în care poate apărea aceeași sarcină. */
  function everyList(): Task[][] {
    const plan = agenda.value
    return [
      calendarTasks.value,
      ...(plan ? [plan.overdue, plan.today, plan.tomorrow, plan.week, plan.later, plan.unscheduled, plan.completedToday] : []),
      ...(overview.value
        ? [
            overview.value.agenda.overdue,
            overview.value.agenda.today,
            overview.value.agenda.tomorrow,
            overview.value.agenda.unscheduled,
            overview.value.agenda.completedToday
          ]
        : [])
    ]
  }

  /** Aplică o modificare pe toate copiile locale ale unei sarcini. */
  function patchLocal(taskId: string, changes: Partial<Task>) {
    for (const list of everyList()) {
      for (const task of list) {
        if (task.id === taskId) Object.assign(task, changes)
      }
    }
  }

  /**
   * Bifează sau redeschide o sarcină din agendă.
   * Modificarea se vede imediat, iar listele se reîncarcă după confirmare.
   */
  async function toggleTask(task: Task) {
    const completed = !task.completed
    patchLocal(task.id, { completed })

    try {
      const data = await api.patch<{ task: Task }>(`/api/tasks/${task.id}`, { completed })
      patchLocal(task.id, data.task)
      await refresh()
    } catch (error) {
      patchLocal(task.id, { completed: !completed })
      throw error
    }
  }

  /** Mută termenul unei sarcini (folosit din calendar și din agendă). */
  async function reschedule(task: Task, dueDate: string | null) {
    const previous = task.dueDate
    patchLocal(task.id, { dueDate })

    try {
      await api.patch<{ task: Task }>(`/api/tasks/${task.id}`, { dueDate })
      await refresh()
    } catch (error) {
      patchLocal(task.id, { dueDate: previous })
      throw error
    }
  }

  /** Reîncarcă doar ce a fost deja adus în pagină. */
  async function refresh() {
    await Promise.all([overview.value ? fetchOverview() : null, agenda.value ? fetchAgenda() : null])
  }

  function reset() {
    overview.value = null
    agenda.value = null
    calendarTasks.value = []
    series.value = []
    streak.value = 0
  }

  return {
    overview,
    agenda,
    agendaGroups,
    totalPlanned,
    calendarTasks,
    series,
    seriesTotals,
    streak,
    loading,
    loadedAt,
    fetchOverview,
    fetchAgenda,
    fetchCalendar,
    fetchStats,
    toggleTask,
    reschedule,
    refresh,
    reset
  }
})
