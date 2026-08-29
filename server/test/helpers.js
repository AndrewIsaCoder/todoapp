process.env.NODE_ENV = 'test'
process.env.DATABASE_FILE = ':memory:'
process.env.JWT_SECRET = 'test-secret-pentru-teste'

import { createApp } from '../src/app.js'
import { closeDb, getDb } from '../src/db/index.js'

const app = createApp()
let server
let baseUrl

/** Pornește serverul de test o singură dată și întoarce adresa lui. */
export async function startTestServer() {
  if (baseUrl) return baseUrl
  getDb()
  await new Promise((resolve) => {
    server = app.listen(0, resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
  return baseUrl
}

export async function stopTestServer() {
  if (server) await new Promise((resolve) => server.close(resolve))
  closeDb()
  server = null
  baseUrl = null
}

/** Apel HTTP simplu către API-ul de test. */
export async function api(method, path, { body, token } = {}) {
  const url = (await startTestServer()) + path
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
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
