import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import WebSocket from 'ws'
import { api, createTestUser, stopTestServer, wsUrl } from './helpers.js'

after(stopTestServer)

/** Deschide o conexiune și așteaptă mesajul de confirmare. */
async function connect(token) {
  const socket = new WebSocket(await wsUrl(token))
  const messages = []
  const waiters = []

  socket.on('message', (raw) => {
    const message = JSON.parse(raw.toString())
    messages.push(message)
    for (const waiter of [...waiters]) {
      if (waiter.match(message)) {
        waiters.splice(waiters.indexOf(waiter), 1)
        waiter.resolve(message)
      }
    }
  })

  /** Așteaptă (cu timeout) un mesaj care corespunde condiției. */
  const waitFor = (match, timeout = 2000) =>
    new Promise((resolve, reject) => {
      const existing = messages.find(match)
      if (existing) return resolve(existing)

      const timer = setTimeout(() => reject(new Error('Nu a sosit mesajul așteptat')), timeout)
      waiters.push({
        match,
        resolve: (message) => {
          clearTimeout(timer)
          resolve(message)
        }
      })
    })

  const closed = new Promise((resolve) => socket.on('close', (code) => resolve(code)))

  await new Promise((resolve, reject) => {
    socket.on('open', resolve)
    socket.on('error', reject)
  }).catch(() => {})

  return {
    socket,
    waitFor,
    closed,
    send: (message) => socket.send(JSON.stringify(message)),
    close: () => socket.close()
  }
}

describe('sincronizare in timp real', () => {
  it('respinge conexiunea fără token valid', async () => {
    const client = await connect('token-inventat')
    const code = await client.closed
    assert.equal(code, 4001)
  })

  it('trimite modificările către ceilalți membri ai proiectului', async () => {
    const owner = await createTestUser()
    const coleg = await createTestUser()

    const project = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Live' }
    })
    const projectId = project.body.project.id

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: coleg.user.email, role: 'editor' }
    })

    const client = await connect(coleg.accessToken)
    await client.waitFor((message) => message.type === 'ready')
    client.send({ type: 'subscribe', projectId })
    await client.waitFor((message) => message.type === 'subscribed')

    await api('POST', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken,
      body: { title: 'Sarcină difuzată' }
    })

    const event = await client.waitFor((message) => message.type === 'task.created')
    assert.equal(event.payload.task.title, 'Sarcină difuzată')
    assert.equal(event.projectId, projectId)

    client.close()
  })

  it('nu difuzează înapoi către conexiunea care a făcut modificarea', async () => {
    const owner = await createTestUser()
    const project = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Ecou' }
    })
    const projectId = project.body.project.id

    const client = await connect(owner.accessToken)
    const ready = await client.waitFor((message) => message.type === 'ready')
    const connectionId = ready.payload.connectionId

    client.send({ type: 'subscribe', projectId })
    await client.waitFor((message) => message.type === 'subscribed')

    await api('POST', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken,
      connectionId,
      body: { title: 'Fără ecou' }
    })

    await assert.rejects(
      client.waitFor((message) => message.type === 'task.created', 400),
      /Nu a sosit mesajul/
    )

    client.close()
  })

  it('refuză abonarea la un proiect fără acces', async () => {
    const owner = await createTestUser()
    const strain = await createTestUser()

    const project = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Privat' }
    })

    const client = await connect(strain.accessToken)
    await client.waitFor((message) => message.type === 'ready')
    client.send({ type: 'subscribe', projectId: project.body.project.id })

    const error = await client.waitFor((message) => message.type === 'error')
    assert.match(error.payload.message, /acces/)

    client.close()
  })

  it('anunță prezența celorlalți membri conectați', async () => {
    const owner = await createTestUser()
    const coleg = await createTestUser()

    const project = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Prezenta' }
    })
    const projectId = project.body.project.id

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: coleg.user.email }
    })

    const primul = await connect(owner.accessToken)
    await primul.waitFor((message) => message.type === 'ready')
    primul.send({ type: 'subscribe', projectId })
    await primul.waitFor((message) => message.type === 'subscribed')

    const alDoilea = await connect(coleg.accessToken)
    await alDoilea.waitFor((message) => message.type === 'ready')
    alDoilea.send({ type: 'subscribe', projectId })

    const presence = await primul.waitFor(
      (message) => message.type === 'presence.changed' && message.payload.users.length === 2
    )

    const ids = presence.payload.users.map((user) => user.id).sort()
    assert.deepEqual(ids, [owner.user.id, coleg.user.id].sort())

    primul.close()
    alDoilea.close()
  })
})
