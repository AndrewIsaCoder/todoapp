import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getSession, setConnectionId } from '@/lib/api'
import { useProjectsStore } from '@/stores/projects'
import { useTasksStore } from '@/stores/tasks'
import { useUiStore } from '@/stores/ui'
import type { Project, RealtimeEvent, User } from '@/types'

type Status = 'idle' | 'connecting' | 'online' | 'offline'

/** Pași de așteptare între reîncercări (ms). */
const BACKOFF = [1000, 2000, 5000, 10000, 20000]

export const useRealtimeStore = defineStore('realtime', () => {
  const status = ref<Status>('idle')
  const presence = ref<User[]>([])
  const connectionId = ref<string | null>(null)

  let socket: WebSocket | null = null
  let attempt = 0
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let subscribedProject: string | null = null
  let manuallyClosed = false

  const isOnline = computed(() => status.value === 'online')

  function socketUrl(token: string) {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    return `${protocol}://${location.host}/ws?token=${encodeURIComponent(token)}`
  }

  function connect() {
    const token = getSession()?.accessToken
    if (!token || socket) return

    manuallyClosed = false
    status.value = 'connecting'
    socket = new WebSocket(socketUrl(token))

    socket.addEventListener('open', () => {
      attempt = 0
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

  function subscribe(projectId: string) {
    if (subscribedProject === projectId) return

    if (subscribedProject) send({ type: 'unsubscribe', projectId: subscribedProject })
    subscribedProject = projectId
    presence.value = []
    send({ type: 'subscribe', projectId })
  }

  function unsubscribe() {
    if (subscribedProject) send({ type: 'unsubscribe', projectId: subscribedProject })
    subscribedProject = null
    presence.value = []
  }

  function disconnect() {
    manuallyClosed = true
    subscribedProject = null

    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }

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

    if (event.type.startsWith('task') || event.type === 'labels.changed' || event.type === 'comments.changed') {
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
    connect,
    disconnect,
    subscribe,
    unsubscribe
  }
})
