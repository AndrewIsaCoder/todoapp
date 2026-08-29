import { Router } from 'express'
import { asyncHandler } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { listActivity } from '../services/activity.js'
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

projectsRouter.use(requireAuth)

projectsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ projects: listProjects(req.user.id) })
  })
)

projectsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = parse(schemas.project, req.body)
    res.status(201).json({ project: createProject(req.user.id, data) })
  })
)

projectsRouter.get(
  '/:projectId',
  asyncHandler(async (req, res) => {
    const project = requireMembership(req.params.projectId, req.user.id)
    res.json({ project, members: listMembers(project.id) })
  })
)

projectsRouter.patch(
  '/:projectId',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id, 'editor')
    const changes = parse(schemas.projectUpdate, req.body)
    res.json({ project: updateProject(req.params.projectId, req.user.id, changes) })
  })
)

projectsRouter.delete(
  '/:projectId',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id, 'owner')
    deleteProject(req.params.projectId)
    res.status(204).end()
  })
)

/* ---------------------------------------------------------------
   Membri
--------------------------------------------------------------- */
projectsRouter.get(
  '/:projectId/members',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id)
    res.json({ members: listMembers(req.params.projectId) })
  })
)

projectsRouter.post(
  '/:projectId/members',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id, 'owner')
    const data = parse(schemas.member, req.body)
    res.status(201).json({ members: addMember(req.params.projectId, req.user.id, data) })
  })
)

projectsRouter.patch(
  '/:projectId/members/:memberId',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id, 'owner')
    const { role } = parse(schemas.memberRole, req.body)
    res.json({
      members: updateMemberRole(req.params.projectId, req.user.id, req.params.memberId, role)
    })
  })
)

projectsRouter.delete(
  '/:projectId/members/:memberId',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id, 'owner')
    res.json({ members: removeMember(req.params.projectId, req.user.id, req.params.memberId) })
  })
)

/* ---------------------------------------------------------------
   Jurnal de activitate
--------------------------------------------------------------- */
projectsRouter.get(
  '/:projectId/activity',
  asyncHandler(async (req, res) => {
    requireMembership(req.params.projectId, req.user.id)
    res.json({ activity: listActivity(req.params.projectId) })
  })
)
