import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

/** Un proiect cu o sarcină, gata de cronometrat. */
async function setup() {
  const owner = await createTestUser()

  const { body: project } = await api('POST', '/api/projects', {
    token: owner.accessToken,
    body: { name: 'Focus' }
  })

  const { body: task } = await api('POST', `/api/projects/${project.project.id}/tasks`, {
    token: owner.accessToken,
    body: { title: 'Scrie raportul', estimateMinutes: 90 }
  })

  return { owner, projectId: project.project.id, task: task.task }
}

describe('pași dintr-o sarcină', () => {
  it('adaugă, bifează și șterge un pas', async () => {
    const { owner, task } = await setup()

    const { status, body } = await api('POST', `/api/tasks/${task.id}/subtasks`, {
      token: owner.accessToken,
      body: { title: 'Adună datele' }
    })

    assert.equal(status, 201)
    assert.equal(body.subtasks.length, 1)
    assert.equal(body.subtasks[0].done, false)

    const subtaskId = body.subtasks[0].id

    const { body: checked } = await api('PATCH', `/api/subtasks/${subtaskId}`, {
      token: owner.accessToken,
      body: { done: true }
    })
    assert.equal(checked.subtasks[0].done, true)

    // Sarcina părinte raportează câți pași sunt bifați.
    const { body: reloaded } = await api('GET', `/api/projects/${task.projectId}/tasks`, {
      token: owner.accessToken
    })
    assert.equal(reloaded.tasks[0].subtaskCount, 1)
    assert.equal(reloaded.tasks[0].subtaskDone, 1)

    const { body: left } = await api('DELETE', `/api/subtasks/${subtaskId}`, {
      token: owner.accessToken
    })
    assert.equal(left.subtasks.length, 0)
  })

  it('nu lasă un străin să adauge pași', async () => {
    const { task } = await setup()
    const strain = await createTestUser()

    const { status } = await api('POST', `/api/tasks/${task.id}/subtasks`, {
      token: strain.accessToken,
      body: { title: 'Ceva' }
    })

    assert.equal(status, 404)
  })
})

describe('timp lucrat', () => {
  it('păstrează estimarea trimisă la creare', async () => {
    const { task } = await setup()

    assert.equal(task.estimateMinutes, 90)
    assert.equal(task.trackedSeconds, 0)
    assert.equal(task.timerStartedAt, null)
  })

  it('pornește și oprește cronometrul', async () => {
    const { owner, task } = await setup()

    const { body: started } = await api('POST', `/api/tasks/${task.id}/timer/start`, {
      token: owner.accessToken
    })
    assert.ok(started.task.timerStartedAt)

    const { body: stopped } = await api('POST', `/api/tasks/${task.id}/timer/stop`, {
      token: owner.accessToken
    })
    assert.equal(stopped.task.timerStartedAt, null)
    // Sub un minut nu se înregistrează nimic.
    assert.equal(stopped.task.trackedSeconds, 0)
  })

  it('adaugă timp manual la totalul sarcinii', async () => {
    const { owner, task } = await setup()

    const { status, body } = await api('POST', `/api/tasks/${task.id}/time`, {
      token: owner.accessToken,
      body: { minutes: 45, note: 'Documentare' }
    })

    assert.equal(status, 200)
    assert.equal(body.task.trackedSeconds, 45 * 60)

    const { body: journal } = await api('GET', '/api/me/time', { token: owner.accessToken })
    assert.equal(journal.entries[0].mode, 'manual')
    assert.equal(journal.entries[0].note, 'Documentare')
  })

  it('înregistrează o sesiune de pomodoro pe sarcină', async () => {
    const { owner, task } = await setup()

    const { status, body } = await api('POST', '/api/me/focus', {
      token: owner.accessToken,
      body: { taskId: task.id, mode: 'focus', seconds: 1500 }
    })

    assert.equal(status, 201)
    assert.equal(body.task.trackedSeconds, 1500)
    assert.equal(body.entries[0].taskTitle, 'Scrie raportul')
  })

  it('refuză sesiunile pe sarcini din alte proiecte', async () => {
    const { task } = await setup()
    const strain = await createTestUser()

    const { status } = await api('POST', '/api/me/focus', {
      token: strain.accessToken,
      body: { taskId: task.id, seconds: 600 }
    })

    assert.equal(status, 404)
  })
})

describe('panoul personal', () => {
  it('grupează sarcinile după termen și numără ce e de făcut azi', async () => {
    const { owner, projectId } = await setup()
    const today = new Date().toISOString().slice(0, 10)

    await api('POST', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken,
      body: { title: 'De azi', dueDate: today, priority: 'High' }
    })
    await api('POST', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken,
      body: { title: 'Restanță', dueDate: '2020-01-01' }
    })

    const { status, body } = await api('GET', `/api/me/overview?today=${today}`, {
      token: owner.accessToken
    })

    assert.equal(status, 200)
    assert.equal(body.counts.dueToday, 1)
    assert.equal(body.counts.overdue, 1)
    assert.equal(body.counts.open, 3)
    assert.equal(body.counts.projects, 1)
    assert.equal(body.priorities.High, 1)
    assert.equal(body.series.length, 14)
    assert.equal(body.projects[0].name, 'Focus')

    const { body: plan } = await api('GET', `/api/me/agenda?today=${today}`, {
      token: owner.accessToken
    })
    assert.equal(plan.today[0].title, 'De azi')
    assert.equal(plan.today[0].projectName, 'Focus')
    assert.equal(plan.overdue[0].title, 'Restanță')
    assert.equal(plan.unscheduled.length, 1)
  })

  it('numără sarcinile finalizate azi și seria de zile', async () => {
    const { owner, projectId, task } = await setup()
    const today = new Date().toISOString().slice(0, 10)

    await api('PATCH', `/api/tasks/${task.id}`, {
      token: owner.accessToken,
      body: { completed: true }
    })

    const { body } = await api('GET', `/api/me/overview?today=${today}`, {
      token: owner.accessToken
    })

    assert.equal(body.counts.completedToday, 1)
    assert.equal(body.streak, 1)
    assert.equal(body.agenda.completedToday[0].projectId, projectId)
  })

  it('nu arată sarcinile altor utilizatori', async () => {
    await setup()
    const strain = await createTestUser()

    const { body } = await api('GET', '/api/me/overview', { token: strain.accessToken })

    assert.equal(body.counts.open, 0)
    assert.equal(body.projects.length, 0)
  })

  it('întoarce sarcinile cu termen din intervalul cerut', async () => {
    const { owner, projectId } = await setup()

    await api('POST', `/api/projects/${projectId}/tasks`, {
      token: owner.accessToken,
      body: { title: 'În interval', dueDate: '2030-06-15' }
    })

    const { body } = await api('GET', '/api/me/calendar?from=2030-06-01&to=2030-06-30', {
      token: owner.accessToken
    })

    assert.equal(body.tasks.length, 1)
    assert.equal(body.tasks[0].title, 'În interval')
  })
})
