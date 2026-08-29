import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

/** Pregătește un proiect cu proprietar și un coleg cu rol de editor. */
async function setup() {
  const owner = await createTestUser()
  const coleg = await createTestUser()

  const { body } = await api('POST', '/api/projects', {
    token: owner.accessToken,
    body: { name: 'Sprint' }
  })

  await api('POST', `/api/projects/${body.project.id}/members`, {
    token: owner.accessToken,
    body: { email: coleg.user.email, role: 'editor' }
  })

  return { owner, coleg, projectId: body.project.id }
}

const addTask = (token, projectId, title, extra = {}) =>
  api('POST', `/api/projects/${projectId}/tasks`, { token, body: { title, ...extra } })

describe('sarcini', () => {
  it('creează o sarcină cu valori implicite', async () => {
    const { owner, projectId } = await setup()

    const { status, body } = await addTask(owner.accessToken, projectId, 'Scrie documentația')

    assert.equal(status, 201)
    assert.equal(body.task.title, 'Scrie documentația')
    assert.equal(body.task.priority, 'Medium')
    assert.equal(body.task.completed, false)
    assert.deepEqual(body.task.labels, [])
  })

  it('respinge titlul gol', async () => {
    const { owner, projectId } = await setup()
    const { status, body } = await addTask(owner.accessToken, projectId, '   ')

    assert.equal(status, 400)
    assert.equal(body.error.details[0].field, 'title')
  })

  it('păstrează ordinea de adăugare și mută sarcinile între ele', async () => {
    const { owner, projectId } = await setup()

    const a = await addTask(owner.accessToken, projectId, 'A')
    const b = await addTask(owner.accessToken, projectId, 'B')
    const c = await addTask(owner.accessToken, projectId, 'C')

    const initial = await api('GET', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken
    })
    assert.deepEqual(
      initial.body.tasks.map((task) => task.title),
      ['A', 'B', 'C']
    )

    // Mută C între A și B.
    const moved = await api('POST', `/api/tasks/${c.body.task.id}/move`, {
      token: owner.accessToken,
      body: { afterTaskId: a.body.task.id, beforeTaskId: b.body.task.id }
    })

    assert.deepEqual(
      moved.body.tasks.map((task) => task.title),
      ['A', 'C', 'B']
    )
  })

  it('reechilibrează pozițiile după mutări repetate în același interval', async () => {
    const { owner, projectId } = await setup()

    const a = await addTask(owner.accessToken, projectId, 'Prima')
    const b = await addTask(owner.accessToken, projectId, 'A doua')
    const mobil = await addTask(owner.accessToken, projectId, 'Mobil')

    let tasks = []
    for (let i = 0; i < 60; i += 1) {
      const response = await api('POST', `/api/tasks/${mobil.body.task.id}/move`, {
        token: owner.accessToken,
        body: { afterTaskId: a.body.task.id, beforeTaskId: b.body.task.id }
      })
      tasks = response.body.tasks
    }

    assert.deepEqual(
      tasks.map((task) => task.title),
      ['Prima', 'Mobil', 'A doua']
    )

    // După reechilibrare pozițiile rămân distincte și în ordine crescătoare.
    const positions = tasks.map((task) => task.position)
    assert.deepEqual(positions, [...positions].sort((x, y) => x - y))
    assert.equal(new Set(positions).size, positions.length)
  })

  it('marchează sarcina ca finalizată și înregistrează momentul', async () => {
    const { owner, projectId } = await setup()
    const created = await addTask(owner.accessToken, projectId, 'De bifat')

    const done = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken,
      body: { completed: true }
    })

    assert.equal(done.body.task.completed, true)
    assert.ok(done.body.task.completedAt)

    const reopened = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken,
      body: { completed: false }
    })
    assert.equal(reopened.body.task.completedAt, null)
  })

  it('atribuie sarcina doar unui membru al proiectului', async () => {
    const { owner, coleg, projectId } = await setup()
    const strain = await createTestUser()
    const created = await addTask(owner.accessToken, projectId, 'De atribuit')

    const ok = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken,
      body: { assigneeId: coleg.user.id }
    })
    assert.equal(ok.body.task.assignee.id, coleg.user.id)

    const gresit = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken,
      body: { assigneeId: strain.user.id }
    })
    assert.equal(gresit.status, 400)
  })

  it('leagă etichetele de sarcină și le refuză pe cele din alt proiect', async () => {
    const { owner, projectId } = await setup()
    const altProiect = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Alt proiect' }
    })

    const eticheta = await api('POST', `/api/projects/${projectId}/labels`, {
      token: owner.accessToken,
      body: { name: 'urgent', color: 'rose' }
    })
    const straina = await api('POST', `/api/projects/${altProiect.body.project.id}/labels`, {
      token: owner.accessToken,
      body: { name: 'alta' }
    })

    const created = await addTask(owner.accessToken, projectId, 'Cu etichetă', {
      labelIds: [eticheta.body.label.id]
    })
    assert.equal(created.body.task.labels[0].name, 'urgent')

    const gresit = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken,
      body: { labelIds: [straina.body.label.id] }
    })
    assert.equal(gresit.status, 400)
  })

  it('adaugă comentarii și le numără pe sarcină', async () => {
    const { owner, coleg, projectId } = await setup()
    const created = await addTask(owner.accessToken, projectId, 'De discutat')

    await api('POST', `/api/tasks/${created.body.task.id}/comments`, {
      token: coleg.accessToken,
      body: { body: 'Preiau eu sarcina asta.' }
    })

    const task = await api('GET', `/api/projects/${projectId}/tasks`, { token: owner.accessToken })
    assert.equal(task.body.tasks[0].commentCount, 1)

    const comments = await api('GET', `/api/tasks/${created.body.task.id}/comments`, {
      token: owner.accessToken
    })
    assert.equal(comments.body.comments[0].author.id, coleg.user.id)
  })

  it('blochează scrierea pentru rolul viewer, dar permite citirea', async () => {
    const { owner, projectId } = await setup()
    const viewer = await createTestUser()

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: viewer.user.email, role: 'viewer' }
    })
    const created = await addTask(owner.accessToken, projectId, 'Vizibilă')

    const citire = await api('GET', `/api/projects/${projectId}/tasks`, {
      token: viewer.accessToken
    })
    assert.equal(citire.status, 200)
    assert.equal(citire.body.tasks.length, 1)

    const scriere = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: viewer.accessToken,
      body: { completed: true }
    })
    assert.equal(scriere.status, 403)
  })

  it('nu permite accesul la sarcinile unui proiect străin', async () => {
    const { owner, projectId } = await setup()
    const strain = await createTestUser()
    const created = await addTask(owner.accessToken, projectId, 'Secretă')

    const citire = await api('GET', `/api/projects/${projectId}/tasks`, {
      token: strain.accessToken
    })
    assert.equal(citire.status, 404)

    const modificare = await api('PATCH', `/api/tasks/${created.body.task.id}`, {
      token: strain.accessToken,
      body: { title: 'Furată' }
    })
    assert.equal(modificare.status, 404)
  })

  it('șterge sarcina și o scoate din listă', async () => {
    const { owner, projectId } = await setup()
    const created = await addTask(owner.accessToken, projectId, 'De șters')

    const sters = await api('DELETE', `/api/tasks/${created.body.task.id}`, {
      token: owner.accessToken
    })
    assert.equal(sters.status, 204)

    const lista = await api('GET', `/api/projects/${projectId}/tasks`, { token: owner.accessToken })
    assert.equal(lista.body.tasks.length, 0)
  })
})
