import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, getSession, setConnectionId } from '@/lib/api'
import { socketUrl } from '@/lib/config'
import { useProjectsStore } from '@/stores/projects'
import { useTasksStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import type { Label, Project, RealtimeEvent, Task, User } from '@/types'

type Status = 'idle' | 'connecting' | 'online' | 'polling' | 'offline'

/** Pași de așteptare între reîncercări (ms). */
const BACKOFF = [1000, 2000, 5000, 10000, 20000]

/** După atâtea încercări eșuate considerăm că serverul nu acceptă WebSocket. */
const WS_ATTEMPTS_BEFORE_POLLING = 2

/** Cât de des cerem modificările când mergem pe interogare periodică. */
const POLL_INTERVAL = 5000

export const useRealtimeStore = defineStore('realtime', () => {
  const status = ref<Status>('idle')
  const presence = ref<User[]>([])
  const connectionId = ref<string | null>(null)

  let socket: WebSocket | null = null
  let attempt = 0
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let subscribedProject: string | null = null
  let manuallyClosed = false
  let openedOnce = false

  const isOnline = computed(() => status.value === 'online' || status.value === 'polling')
  /** Adevărat când modificările vin instant, nu la interval. */
  const isLive = computed(() => status.value === 'online')

  function connect() {
    const token = getSession()?.accessToken
    if (!token || socket) return

    manuallyClosed = false
    status.value = 'connecting'

    try {
      socket = new WebSocket(socketUrl(`/ws?token=${encodeURIComponent(token)}`))
    } catch {
      // Unele medii resping direct construirea conexiunii.
      startPolling()
      return
    }

    socket.addEventListener('open', () => {
      attempt = 0
      openedOnce = true
      stopPolling()
      status.value = 'online'
      if (subscribedProject) send({ type: 'subscribe', projectId: subscribedProject })
    })

    socket.addEventListener('message', (event) => {
      try {
        handle(JSON.parse(event.data) as RealtimeEvent)
      } catch {
        /* mesaj neînțeles — îl ignorăm */
      }
    })

    socket.addEventListener('close', () => {
      socket = null
      connectionId.value = null
      setConnectionId(null)
      presence.value = []

      if (manuallyClosed) {
        status.value = 'idle'
        return
      }

      // Pe platformele serverless (Vercel) WebSocket-ul nu există deloc.
      // După câteva încercări trecem pe interogare periodică și rămânem acolo.
      if (!openedOnce && attempt >= WS_ATTEMPTS_BEFORE_POLLING) {
        startPolling()
        return
      }

      status.value = 'offline'
      scheduleReconnect()
    })

    socket.addEventListener('error', () => socket?.close())
  }

  function scheduleReconnect() {
    if (reconnectTimer) return

    const delay = BACKOFF[Math.min(attempt, BACKOFF.length - 1)]
    attempt += 1

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connect()
    }, delay)
  }

  function send(message: Record<string, unknown>) {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message))
    }
  }

  /* ---------------------------------------------------------------
     Interogare periodică — varianta fără WebSocket
  --------------------------------------------------------------- */

  /** Amprentă a listei: se schimbă la orice modificare vizibilă. */
  function signature(tasks: Task[]) {
    return tasks
      .map((task) => `${task.id}:${task.updatedAt}:${task.position}:${task.commentCount}`)
      .sort()
      .join('|')
  }

  async function poll() {
    const tasks = useTasksStore()
    const projectId = subscribedProject

    // Nu suprascriem starea în timp ce utilizatorul are o modificare în curs.
    if (!projectId || document.hidden || tasks.pendingWrites > 0) return

    try {
      const data = await api.get<{ tasks: Task[]; labels: Label[] }>(
        `/api/projects/${projectId}/tasks`
      )

      if (projectId !== subscribedProject || tasks.pendingWrites > 0) return

      if (signature(data.tasks) !== signature(tasks.tasks)) {
        tasks.tasks = data.tasks
      }
      tasks.labels = data.labels

      status.value = 'polling'
    } catch {
      status.value = 'offline'
    }
  }

  /** La revenirea în tab cerem imediat modificările, fără să așteptăm intervalul. */
  const onVisibility = () => {
    if (!document.hidden && pollTimer) poll()
  }

  function startPolling() {
    if (pollTimer) return

    status.value = 'polling'
    pollTimer = setInterval(poll, POLL_INTERVAL)
    document.addEventListener('visibilitychange', onVisibility)
    poll()
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }

  /* ---------------------------------------------------------------
     Abonare la proiectul deschis
  --------------------------------------------------------------- */
  function subscribe(projectId: string) {
    if (subscribedProject === projectId) return

    if (subscribedProject) send({ type: 'unsubscribe', projectId: subscribedProject })
    subscribedProject = projectId
    presence.value = []
    send({ type: 'subscribe', projectId })

    if (pollTimer) poll()
  }

  function unsubscribe() {
    if (subscribedProject) send({ type: 'unsubscribe', projectId: subscribedProject })
    subscribedProject = null
    presence.value = []
  }

  function disconnect() {
    manuallyClosed = true
    subscribedProject = null
    openedOnce = false
    attempt = 0

    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }

    stopPolling()
    socket?.close()
    socket = null
    status.value = 'idle'
  }

  /** Traduce evenimentele serverului în modificări de stare locală. */
  function handle(event: RealtimeEvent) {
    const tasks = useTasksStore()
    const projects = useProjectsStore()
    const ui = useUiStore()

    if (event.type === 'ready') {
      connectionId.value = (event.payload as { connectionId: string }).connectionId
      setConnectionId(connectionId.value)
      return
    }

    if (event.type === 'subscribed' || event.type === 'presence.changed') {
      presence.value = (event.payload as { users: User[] }).users ?? []
      return
    }

    if (event.type === 'error') {
      return
    }

    // Evenimentele de conținut privesc doar proiectul deschis.
    if (event.projectId && event.projectId !== tasks.projectId) return

    if (
      event.type.startsWith('task') ||
      event.type === 'labels.changed' ||
      event.type === 'comments.changed'
    ) {
      tasks.applyRealtime(event.type, event.payload as Record<string, unknown>)
      return
    }

    if (event.type === 'project.updated') {
      projects.upsert((event.payload as { project: Project }).project)
      return
    }

    if (event.type === 'members.changed') {
      projects.members = (event.payload as { members: typeof projects.members }).members
      return
    }

    if (event.type === 'project.deleted') {
      const { projectId } = event.payload as { projectId: string }
      projects.drop(projectId)
      ui.notify('Proiectul a fost șters de proprietar')
    }
  }

  return {
    status,
    presence,
    connectionId,
    isOnline,
    isLive,
    connect,
    disconnect,
    subscribe,
    unsubscribe
  }
})
