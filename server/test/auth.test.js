import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

describe('autentificare', () => {
  it('înregistrează un utilizator nou și întoarce token-uri', async () => {
    const { status, body } = await api('POST', '/api/auth/register', {
      body: { email: 'ana@test.ro', name: 'Ana Pop', password: 'parola-sigura-123' }
    })

    assert.equal(status, 201)
    assert.equal(body.user.email, 'ana@test.ro')
    assert.ok(body.accessToken)
    assert.ok(body.refreshToken)
    assert.equal(body.user.passwordHash, undefined)
  })

  it('respinge emailul duplicat', async () => {
    await api('POST', '/api/auth/register', {
      body: { email: 'dan@test.ro', name: 'Dan Ion', password: 'parola-sigura-123' }
    })
    const { status, body } = await api('POST', '/api/auth/register', {
      body: { email: 'dan@test.ro', name: 'Dan Ion', password: 'parola-sigura-123' }
    })

    assert.equal(status, 409)
    assert.equal(body.error.code, 'conflict')
  })

  it('respinge parola prea scurtă cu detalii pe câmp', async () => {
    const { status, body } = await api('POST', '/api/auth/register', {
      body: { email: 'scurt@test.ro', name: 'Test', password: '123' }
    })

    assert.equal(status, 400)
    assert.equal(body.error.details[0].field, 'password')
  })

  it('permite autentificarea și respinge parola greșită', async () => {
    const user = await createTestUser()

    const ok = await api('POST', '/api/auth/login', {
      body: { email: user.user.email, password: user.password }
    })
    assert.equal(ok.status, 200)

    const failed = await api('POST', '/api/auth/login', {
      body: { email: user.user.email, password: 'altceva-gresit' }
    })
    assert.equal(failed.status, 401)
  })

  it('protejează /me și îl deschide cu token valid', async () => {
    const anonim = await api('GET', '/api/auth/me')
    assert.equal(anonim.status, 401)

    const user = await createTestUser()
    const autentificat = await api('GET', '/api/auth/me', { token: user.accessToken })

    assert.equal(autentificat.status, 200)
    assert.equal(autentificat.body.user.id, user.user.id)
  })

  it('rotește refresh token-ul și invalidează token-ul vechi', async () => {
    const user = await createTestUser()

    const refreshed = await api('POST', '/api/auth/refresh', {
      body: { refreshToken: user.refreshToken }
    })
    assert.equal(refreshed.status, 200)
    assert.notEqual(refreshed.body.refreshToken, user.refreshToken)

    const reused = await api('POST', '/api/auth/refresh', {
      body: { refreshToken: user.refreshToken }
    })
    assert.equal(reused.status, 401)
  })

  it('închide sesiunea la logout, iar access token-ul nu mai este acceptat', async () => {
    const user = await createTestUser()
    await api('POST', '/api/auth/logout', { body: { refreshToken: user.refreshToken } })

    const { status } = await api('GET', '/api/auth/me', { token: user.accessToken })
    assert.equal(status, 401)
  })
})
