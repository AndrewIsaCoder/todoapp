import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { api, createTestUser, stopTestServer } from './helpers.js'

after(stopTestServer)

describe('proiecte si permisiuni', () => {
  it('creează un proiect și îl întoarce în listă cu rolul de proprietar', async () => {
    const owner = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Lansare site', color: 'sky' }
    })

    assert.equal(created.status, 201)
    assert.equal(created.body.project.role, 'owner')

    const list = await api('GET', '/api/projects', { token: owner.accessToken })
    assert.equal(list.body.projects.length, 1)
    assert.equal(list.body.projects[0].name, 'Lansare site')
    assert.equal(list.body.projects[0].memberCount, 1)
  })

  it('ascunde proiectele altor utilizatori', async () => {
    const owner = await createTestUser()
    const strain = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Proiect privat' }
    })

    const list = await api('GET', '/api/projects', { token: strain.accessToken })
    assert.equal(list.body.projects.length, 0)

    const direct = await api('GET', `/api/projects/${created.body.project.id}`, {
      token: strain.accessToken
    })
    assert.equal(direct.status, 404)
  })

  it('adaugă un membru și îi acordă acces', async () => {
    const owner = await createTestUser()
    const coleg = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Echipa' }
    })
    const projectId = created.body.project.id

    const added = await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: coleg.user.email, role: 'editor' }
    })

    assert.equal(added.status, 201)
    assert.equal(added.body.members.length, 2)

    const listaColegului = await api('GET', '/api/projects', { token: coleg.accessToken })
    assert.equal(listaColegului.body.projects[0].id, projectId)
    assert.equal(listaColegului.body.projects[0].role, 'editor')
  })

  it('nu lasă un viewer să modifice proiectul', async () => {
    const owner = await createTestUser()
    const viewer = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Doar citire' }
    })
    const projectId = created.body.project.id

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: viewer.user.email, role: 'viewer' }
    })

    const patch = await api('PATCH', `/api/projects/${projectId}`, {
      token: viewer.accessToken,
      body: { name: 'Nume nou' }
    })

    assert.equal(patch.status, 403)
    assert.equal(patch.body.error.code, 'forbidden')
  })

  it('nu lasă un editor să șteargă proiectul sau să gestioneze membrii', async () => {
    const owner = await createTestUser()
    const editor = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Proiect' }
    })
    const projectId = created.body.project.id

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: editor.user.email, role: 'editor' }
    })

    const sters = await api('DELETE', `/api/projects/${projectId}`, { token: editor.accessToken })
    assert.equal(sters.status, 403)

    const invitat = await api('POST', `/api/projects/${projectId}/members`, {
      token: editor.accessToken,
      body: { email: 'oricine@test.ro' }
    })
    assert.equal(invitat.status, 403)
  })

  it('refuză eliminarea proprietarului din proiect', async () => {
    const owner = await createTestUser()
    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Proiect' }
    })

    const result = await api(
      'DELETE',
      `/api/projects/${created.body.project.id}/members/${owner.user.id}`,
      { token: owner.accessToken }
    )

    assert.equal(result.status, 400)
  })

  it('scrie în jurnalul de activitate crearea proiectului și adăugarea membrilor', async () => {
    const owner = await createTestUser()
    const coleg = await createTestUser()

    const created = await api('POST', '/api/projects', {
      token: owner.accessToken,
      body: { name: 'Cu jurnal' }
    })
    const projectId = created.body.project.id

    await api('POST', `/api/projects/${projectId}/members`, {
      token: owner.accessToken,
      body: { email: coleg.user.email }
    })

    const { body } = await api('GET', `/api/projects/${projectId}/activity`, {
      token: owner.accessToken
    })

    const tipuri = body.activity.map((entry) => entry.type)
    assert.ok(tipuri.includes('project.created'))
    assert.ok(tipuri.includes('member.added'))
  })
})
