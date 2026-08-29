import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { listActivity } from '../services/activity.js'
import { publish } from '../realtime/hub.js'
import {
  addMember,
  createProject,
  deleteProject,
  listMembers,
  listProjects,
  removeMember,
  requireMembership,
  updateMemberRole,
  updateProject
} from '../services/projects.js'

export const projectsRouter = Router()

/** Id-ul conexiunii care a inițiat cererea, ca să nu îi trimitem propriul eveniment înapoi. */
const origin = (req) => ({ exceptConnectionId: req.headers['x-connection-id'] })

projectsRouter.use(requireAuth)

projectsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ projects: await listProjects(req.user.id) })
  })
)

projectsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.project, req.body)
    res.status(201).json({ project: await createProject(req.user.id, data) })
  })
)

projectsRouter.get(
  '/:projectId',
  asyncHandler(async (req, res) => {
    const project = await requireMembership(req.params.projectId, req.user.id)
    res.json({ project, members: await listMembers(project.id) })
  })
)

projectsRouter.patch(
  '/:projectId',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id, 'editor')
    const changes = parse(schemas.projectUpdate, req.body)
    const project = await updateProject(req.params.projectId, req.user.id, changes)

    publish(project.id, 'project.updated', { project }, origin(req))
    res.json({ project })
  })
)

projectsRouter.delete(
  '/:projectId',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id, 'owner')
    publish(req.params.projectId, 'project.deleted', { projectId: req.params.projectId })
    await deleteProject(req.params.projectId)
    res.status(204).end()
  })
)

/* ---------------------------------------------------------------
   Membri
--------------------------------------------------------------- */
projectsRouter.get(
  '/:projectId/members',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id)
    res.json({ members: await listMembers(req.params.projectId) })
  })
)

projectsRouter.post(
  '/:projectId/members',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id, 'owner')
    const data = parse(schemas.member, req.body)
    const members = await addMember(req.params.projectId, req.user.id, data)

    publish(req.params.projectId, 'members.changed', { members }, origin(req))
    res.status(201).json({ members })
  })
)

projectsRouter.patch(
  '/:projectId/members/:memberId',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id, 'owner')
    const { role } = parse(schemas.memberRole, req.body)
    const members = await updateMemberRole(
      req.params.projectId,
      req.user.id,
      req.params.memberId,
      role
    )

    publish(req.params.projectId, 'members.changed', { members }, origin(req))
    res.json({ members })
  })
)

projectsRouter.delete(
  '/:projectId/members/:memberId',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id, 'owner')
    const members = await removeMember(req.params.projectId, req.user.id, req.params.memberId)

    publish(req.params.projectId, 'members.changed', { members }, origin(req))
    res.json({ members })
  })
)

/* ---------------------------------------------------------------
   Jurnal de activitate
--------------------------------------------------------------- */
projectsRouter.get(
  '/:projectId/activity',
  asyncHandler(async (req, res) => {
    await requireMembership(req.params.projectId, req.user.id)
    res.json({ activity: await listActivity(req.params.projectId) })
  })
)
