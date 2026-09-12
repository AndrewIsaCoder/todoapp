import { verifyToken } from '../lib/crypto.js'
import { findUserById, toPublicUser } from '../services/users.js'
import { isSessionActive } from '../services/sessions.js'
import { requireMembership } from '../services/projects.js'

/**
 * Hub-ul de evenimente în timp real.
 *
 * Fiecare conexiune se autentifică cu access token-ul din query string, apoi se
 * abonează la proiectele la care are acces. Mutațiile din API sunt difuzate
 * tuturor membrilor conectați ai proiectului respectiv.
 */

/** projectId -> Set<WebSocket> */
const rooms = new Map()

let wss = null

const send = (socket, message) => {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

/** Difuzează un eveniment tuturor abonaților unui proiect. */
export function publish(projectId, type, payload, { exceptConnectionId } = {}) {
  const room = rooms.get(projectId)
  if (!room) return

  const message = { type, projectId, payload, at: new Date().toISOString() }

  for (const socket of room) {
    if (exceptConnectionId && socket.connectionId === exceptConnectionId) continue
    send(socket, message)
  }
}

/**
 * Id-urile utilizatorilor cu o conexiune WebSocket deschisă, în orice proiect.
 * Pe platformele fără WebSocket lista rămâne goală și contează doar `last_seen_at`.
 */
export function connectedUserIds() {
  const ids = new Set()
  for (const socket of wss?.clients ?? []) {
    if (socket.user?.id) ids.add(socket.user.id)
  }
  return ids
}

/** Lista utilizatorilor conectați la un proiect (unici, după id). */
function presenceFor(projectId) {
  const room = rooms.get(projectId)
  if (!room) return []

  const byId = new Map()
  for (const socket of room) {
    byId.set(socket.user.id, socket.user)
  }
  return [...byId.values()]
}

function joinRoom(socket, projectId) {
  if (!rooms.has(projectId)) rooms.set(projectId, new Set())
  rooms.get(projectId).add(socket)
  socket.projects.add(projectId)

  publish(projectId, 'presence.changed', { users: presenceFor(projectId) })
}

function leaveRoom(socket, projectId) {
  const room = rooms.get(projectId)
  if (!room) return

  room.delete(socket)
  socket.projects.delete(projectId)

  if (room.size === 0) {
    rooms.delete(projectId)
  } else {
    publish(projectId, 'presence.changed', { users: presenceFor(projectId) })
  }
}

/**
 * Atașează serverul WebSocket la serverul HTTP existent.
 *
 * `ws` este importat abia aici, ca mediile fără server persistent (Vercel) să
 * nu îl încarce degeaba — acolo clientul trece oricum pe interogare periodică.
 */
export async function attachRealtime(server) {
  const { WebSocketServer } = await import('ws')
  wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', async (socket, request) => {
    const url = new URL(request.url, 'http://localhost')
    const payload = verifyToken(url.searchParams.get('token'))

    if (!payload?.sub || (payload.sid && !(await isSessionActive(payload.sid)))) {
      send(socket, { type: 'error', payload: { message: 'Token invalid' } })
      socket.close(4001, 'unauthorized')
      return
    }

    const user = await findUserById(payload.sub)
    if (!user) {
      socket.close(4001, 'unauthorized')
      return
    }

    socket.user = toPublicUser(user)
    socket.connectionId = `${user.id}:${Date.now()}:${Math.random().toString(16).slice(2)}`
    socket.projects = new Set()
    socket.isAlive = true

    send(socket, { type: 'ready', payload: { connectionId: socket.connectionId } })

    socket.on('pong', () => {
      socket.isAlive = true
    })

    socket.on('message', async (raw) => {
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        return send(socket, { type: 'error', payload: { message: 'Mesaj invalid' } })
      }

      if (message.type === 'subscribe' && typeof message.projectId === 'string') {
        try {
          await requireMembership(message.projectId, socket.user.id)
        } catch {
          return send(socket, {
            type: 'error',
            payload: { message: 'Nu ai acces la acest proiect' }
          })
        }

        joinRoom(socket, message.projectId)
        send(socket, {
          type: 'subscribed',
          projectId: message.projectId,
          payload: { users: presenceFor(message.projectId) }
        })
      }

      if (message.type === 'unsubscribe' && typeof message.projectId === 'string') {
        leaveRoom(socket, message.projectId)
      }

      if (message.type === 'ping') {
        send(socket, { type: 'pong' })
      }
    })

    socket.on('close', () => {
      for (const projectId of [...socket.projects]) leaveRoom(socket, projectId)
    })
  })

  // Deconectăm socket-urile care nu mai răspund (rețea căzută, tab închis brusc).
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!socket.isAlive) {
        socket.terminate()
        continue
      }
      socket.isAlive = false
      socket.ping()
    }
  }, 30_000)

  wss.on('close', () => clearInterval(heartbeat))

  return wss
}

/** Închide hub-ul (folosit în teste). */
export function closeRealtime() {
  rooms.clear()
  if (wss) {
    wss.close()
    wss = null
  }
}
