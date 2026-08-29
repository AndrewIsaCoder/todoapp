import './env.js'

import { createApp } from '../src/app.js'
import { closeDb, initDb } from '../src/db/index.js'
import { attachRealtime, closeRealtime } from '../src/realtime/hub.js'

const app = createApp()
let server
let baseUrl

/** Pornește serverul de test o singură dată și întoarce adresa lui. */
export async function startTestServer() {
  if (baseUrl) return baseUrl
  await initDb()
  await new Promise((resolve) => {
    server = app.listen(0, resolve)
  })
  await attachRealtime(server)
  baseUrl = `http://127.0.0.1:${server.address().port}`
  return baseUrl
}

export async function stopTestServer() {
  closeRealtime()
  if (server) await new Promise((resolve) => server.close(resolve))
  await closeDb()
  server = null
  baseUrl = null
}

/** Adresa WebSocket a serverului de test. */
export async function wsUrl(token) {
  const base = await startTestServer()
  return `${base.replace('http', 'ws')}/ws?token=${encodeURIComponent(token)}`
}

/** Apel HTTP simplu către API-ul de test. */
export async function api(method, path, { body, token, connectionId } = {}) {
  const url = (await startTestServer()) + path
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(connectionId ? { 'X-Connection-Id': connectionId } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  const text = await response.text()
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null
  }
}

let counter = 0

/** Creează un utilizator nou și întoarce datele lui împreună cu token-ul. */
export async function createTestUser(overrides = {}) {
  counter += 1
  const payload = {
    email: `user${counter}-${Date.now()}@test.ro`,
    name: `Utilizator ${counter}`,
    password: 'parola-sigura-123',
    ...overrides
  }

  const { body } = await api('POST', '/api/auth/register', { body: payload })
  return { ...body, password: payload.password }
}
