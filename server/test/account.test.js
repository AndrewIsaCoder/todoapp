import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

describe('profil și preferințe', () => {
  it('întoarce preferințele implicite pentru un cont nou', async () => {
    const user = await createTestUser()

    assert.equal(user.user.preferences.theme, 'system')
    assert.equal(user.user.preferences.focusMinutes, 25)
    assert.equal(user.user.onboardedAt, null)
  })

  it('actualizează datele de profil', async () => {
    const user = await createTestUser()

    const { status, body } = await api('PATCH', '/api/auth/me', {
      token: user.accessToken,
      body: { name: 'Ana Maria', roleTitle: 'Product Manager', bio: 'Îmi plac listele.', avatarHue: 200 }
    })

    assert.equal(status, 200)
    assert.equal(body.user.name, 'Ana Maria')
    assert.equal(body.user.roleTitle, 'Product Manager')
    assert.equal(body.user.avatarHue, 200)
    assert.equal(body.user.passwordHash, undefined)
  })

  it('salvează doar preferințele trimise', async () => {
    const user = await createTestUser()

    const { body } = await api('PATCH', '/api/auth/preferences', {
      token: user.accessToken,
      body: { theme: 'dark', focusMinutes: 50 }
    })

    assert.equal(body.preferences.theme, 'dark')
    assert.equal(body.preferences.focusMinutes, 50)
    // Restul rămân la valorile implicite.
    assert.equal(body.preferences.shortBreakMinutes, 5)

    const { body: reloaded } = await api('GET', '/api/auth/me', { token: user.accessToken })
    assert.equal(reloaded.user.preferences.theme, 'dark')
  })

  it('respinge o preferință în afara intervalului', async () => {
    const user = await createTestUser()

    const { status, body } = await api('PATCH', '/api/auth/preferences', {
      token: user.accessToken,
      body: { focusMinutes: 500 }
    })

    assert.equal(status, 400)
    assert.equal(body.error.details[0].field, 'focusMinutes')
  })

  it('marchează ghidul de bun venit ca parcurs', async () => {
    const user = await createTestUser()

    const { body } = await api('POST', '/api/auth/onboarding', {
      token: user.accessToken,
      body: { completed: true }
    })

    assert.ok(body.user.onboardedAt)
  })
})

describe('parolă și sesiuni', () => {
  it('schimbă parola și închide celelalte sesiuni', async () => {
    const user = await createTestUser()

    // A doua autentificare simulează un alt dispozitiv.
    const { body: other } = await api('POST', '/api/auth/login', {
      body: { email: user.user.email, password: user.password }
    })

    const { status } = await api('POST', '/api/auth/password', {
      token: user.accessToken,
      body: { currentPassword: user.password, newPassword: 'parola-noua-456' }
    })
    assert.equal(status, 200)

    // Sesiunea curentă rămâne validă, cea de pe alt dispozitiv nu.
    const { status: mine } = await api('GET', '/api/auth/me', { token: user.accessToken })
    assert.equal(mine, 200)

    const { status: theirs } = await api('GET', '/api/auth/me', { token: other.accessToken })
    assert.equal(theirs, 401)

    const { status: login } = await api('POST', '/api/auth/login', {
      body: { email: user.user.email, password: 'parola-noua-456' }
    })
    assert.equal(login, 200)
  })

  it('respinge parola actuală greșită', async () => {
    const user = await createTestUser()

    const { status, body } = await api('POST', '/api/auth/password', {
      token: user.accessToken,
      body: { currentPassword: 'gresita-total', newPassword: 'parola-noua-456' }
    })

    assert.equal(status, 400)
    assert.equal(body.error.details[0].field, 'currentPassword')
  })

  it('listează sesiunile active și o poate închide pe cea de pe alt dispozitiv', async () => {
    const user = await createTestUser()
    await api('POST', '/api/auth/login', {
      body: { email: user.user.email, password: user.password }
    })

    const { body } = await api('GET', '/api/auth/sessions', { token: user.accessToken })
    assert.equal(body.sessions.length, 2)

    const current = body.sessions.find((session) => session.current)
    const other = body.sessions.find((session) => !session.current)
    assert.ok(current)

    const { status, body: left } = await api('DELETE', `/api/auth/sessions/${other.id}`, {
      token: user.accessToken
    })

    assert.equal(status, 200)
    assert.equal(left.sessions.length, 1)
    assert.equal(left.sessions[0].current, true)
  })
})
