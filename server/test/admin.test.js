import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

/** Administratorul din `ADMIN_EMAILS` (vezi test/env.js), creat o singură dată. */
let admin

before(async () => {
  admin = await createTestUser({ email: 'sef@test.ro', name: 'Șefa Echipei' })
})

describe('accesul la panoul de administrare', () => {
  it('marchează contul din ADMIN_EMAILS ca administrator', () => {
    assert.equal(admin.user.isAdmin, true)
  })

  it('un cont obișnuit nu este administrator și primește 403', async () => {
    const user = await createTestUser()
    assert.equal(user.user.isAdmin, false)

    for (const path of ['/api/admin/overview', '/api/admin/users', `/api/admin/users/${user.user.id}`]) {
      const { status } = await api('GET', path, { token: user.accessToken })
      assert.equal(status, 403, path)
    }
  })

  it('fără autentificare răspunde 401', async () => {
    const { status } = await api('GET', '/api/admin/overview')
    assert.equal(status, 401)
  })
})

describe('prezentarea generală', () => {
  it('numără conturile, proiectele și ce se face cel mai des', async () => {
    const user = await createTestUser()

    const { body: project } = await api('POST', '/api/projects', {
      token: user.accessToken,
      body: { name: 'Raport' }
    })
    const { body: task } = await api('POST', `/api/projects/${project.project.id}/tasks`, {
      token: user.accessToken,
      body: { title: 'Prima' }
    })
    await api('POST', `/api/projects/${project.project.id}/tasks`, {
      token: user.accessToken,
      body: { title: 'A doua' }
    })
    await api('PATCH', `/api/tasks/${task.task.id}`, {
      token: user.accessToken,
      body: { completed: true }
    })
    await api('POST', '/api/me/focus', { token: user.accessToken, body: { seconds: 900 } })

    const { status, body } = await api('GET', '/api/admin/overview?days=7', { token: admin.accessToken })

    assert.equal(status, 200)
    assert.ok(body.totals.users >= 2)
    assert.ok(body.totals.newToday >= 2)
    assert.ok(body.totals.admins >= 1)
    assert.ok(body.totals.tasks >= 2)
    assert.ok(body.totals.completedTasks >= 1)
    assert.ok(body.totals.focusSeconds >= 900)
    assert.equal(body.series.length, 7)

    const created = body.actions.find((entry) => entry.type === 'task.created')
    assert.ok(created.count >= 2)
    assert.ok(body.actions.some((entry) => entry.type === 'focus.session'))

    // Cine a lucrat apare în clasament.
    assert.ok(body.leaders.some((leader) => leader.id === user.user.id))
    assert.ok(body.feed.some((entry) => entry.actor.id === user.user.id))
  })

  it('arată cine e online și pe ce pagină', async () => {
    const user = await createTestUser()

    const { status } = await api('POST', '/api/auth/heartbeat', {
      token: user.accessToken,
      body: { page: 'focus', navigated: true }
    })
    assert.equal(status, 204)

    const { body } = await api('GET', '/api/admin/overview', { token: admin.accessToken })
    const entry = body.online.find((item) => item.id === user.user.id)

    assert.ok(entry, 'utilizatorul trebuie să apară online')
    assert.equal(entry.lastPage, 'focus')
    assert.ok(body.totals.online >= 1)
    assert.ok(body.pages.some((page) => page.page === 'focus' && page.visits >= 1))
  })

  it('pune paginile necunoscute sub „other”', async () => {
    const user = await createTestUser()

    await api('POST', '/api/auth/heartbeat', {
      token: user.accessToken,
      body: { page: '<script>', navigated: true }
    })

    const { body } = await api('GET', `/api/admin/users/${user.user.id}`, { token: admin.accessToken })
    assert.equal(body.user.lastPage, 'other')
  })
})

describe('lista de utilizatori', () => {
  it('caută după nume și nu expune parolele', async () => {
    const user = await createTestUser({ name: 'Zamfira Căutată' })

    const { status, body } = await api('GET', '/api/admin/users?search=zamfira', {
      token: admin.accessToken
    })

    assert.equal(status, 200)
    assert.equal(body.total, 1)
    assert.equal(body.users[0].id, user.user.id)
    assert.equal(body.users[0].password_hash, undefined)
    assert.equal(body.users[0].passwordHash, undefined)
    assert.ok('stats' in body.users[0])
  })

  it('tratează caracterele speciale din căutare literal', async () => {
    const { body } = await api('GET', '/api/admin/users?search=%25', { token: admin.accessToken })
    assert.equal(body.total, 0)
  })

  it('filtrează administratorii', async () => {
    const { body } = await api('GET', '/api/admin/users?filter=admins', { token: admin.accessToken })

    assert.ok(body.users.length >= 1)
    assert.ok(body.users.every((user) => user.isAdmin))
  })

  it('arată detaliile unui cont, cu proiecte și sesiuni', async () => {
    const user = await createTestUser()
    await api('POST', '/api/projects', { token: user.accessToken, body: { name: 'Detalii' } })

    const { status, body } = await api('GET', `/api/admin/users/${user.user.id}`, {
      token: admin.accessToken
    })

    assert.equal(status, 200)
    assert.equal(body.user.email, user.user.email)
    assert.equal(body.projects[0].name, 'Detalii')
    assert.equal(body.projects[0].role, 'owner')
    assert.equal(body.sessions.length, 1)
    assert.equal(body.series.length, 30)
    assert.equal(body.activity[0].type, 'project.created')
  })

  it('răspunde 404 pentru un cont inexistent', async () => {
    const { status } = await api('GET', '/api/admin/users/nu-exista', { token: admin.accessToken })
    assert.equal(status, 404)
  })
})

describe('acțiuni de administrare', () => {
  it('promovează un cont, care primește apoi acces', async () => {
    const user = await createTestUser()

    const { status, body } = await api('PATCH', `/api/admin/users/${user.user.id}`, {
      token: admin.accessToken,
      body: { isAdmin: true }
    })

    assert.equal(status, 200)
    assert.equal(body.user.isAdmin, true)

    const { status: access } = await api('GET', '/api/admin/overview', { token: user.accessToken })
    assert.equal(access, 200)

    await api('PATCH', `/api/admin/users/${user.user.id}`, {
      token: admin.accessToken,
      body: { isAdmin: false }
    })
    const { status: revoked } = await api('GET', '/api/admin/overview', { token: user.accessToken })
    assert.equal(revoked, 403)
  })

  it('nu îți poți retrage singur drepturile', async () => {
    const { status } = await api('PATCH', `/api/admin/users/${admin.user.id}`, {
      token: admin.accessToken,
      body: { isAdmin: false }
    })

    assert.equal(status, 400)
  })

  it('nu retrage drepturile unui cont din ADMIN_EMAILS', async () => {
    const helper = await createTestUser()
    await api('PATCH', `/api/admin/users/${helper.user.id}`, {
      token: admin.accessToken,
      body: { isAdmin: true }
    })

    const { status, body } = await api('PATCH', `/api/admin/users/${admin.user.id}`, {
      token: helper.accessToken,
      body: { isAdmin: false }
    })

    assert.equal(status, 400)
    assert.match(body.error.message, /ADMIN_EMAILS/)
  })

  it('deconectează un cont de pe toate dispozitivele', async () => {
    const user = await createTestUser()
    await api('POST', '/api/auth/login', { body: { email: user.user.email, password: user.password } })

    const { status, body } = await api('DELETE', `/api/admin/users/${user.user.id}/sessions`, {
      token: admin.accessToken
    })

    assert.equal(status, 200)
    assert.equal(body.revoked, 2)
    assert.equal(body.sessions.length, 0)

    const { status: me } = await api('GET', '/api/auth/me', { token: user.accessToken })
    assert.equal(me, 401)
  })
})
