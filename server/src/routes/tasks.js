import { Router } from 'express'
import { asyncHandler, HttpError } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { requireMembership } from '../services/projects.js'
import {
  createComment,
  createLabel,
  createTask,
  deleteLabel,
  deleteTask,
  getTask,
  listComments,
  listLabels,
  listTasks,
  moveTask,
  updateTask
} from '../services/tasks.js'

export const tasksRouter = Router({ mergeParams: true })

tasksRouter.use(requireAuth)

/** Verifică accesul la proiectul din URL și reține rolul pentru handlerele următoare. */
const withProject = (minimumRole) =>
  asyncHandler(async (req, res, next) => {
    req.project = requireMembership(req.params.projectId, req.user.id, minimumRole)
    next()
  })

/** Pentru rutele care pornesc de la un task: deducem proiectul din task. */
const withTask = (minimumRole) =>
  asyncHandler(async (req, res, next) => {
    const task = getTask(req.params.taskId)
    req.project = requireMembership(task.projectId, req.user.id, minimumRole)
    req.task = task
    next()
  })

/* ---------------------------------------------------------------
   Taskuri dintr-un proiect
--------------------------------------------------------------- */
tasksRouter.get(
  '/projects/:projectId/tasks',
  withProject('viewer'),
  asyncHandler(async (req, res) => {
    res.json({
      tasks: listTasks(req.params.projectId),
      labels: listLabels(req.params.projectId)
    })
  })
)

tasksRouter.post(
  '/projects/:projectId/tasks',
  withProject('editor'),
  asyncHandler(async (req, res) => {
    const data = parse(schemas.task, req.body)
    const task = createTask(req.params.projectId, req.user.id, data)
    res.status(201).json({ task })
  })
)

tasksRouter.patch(
  '/tasks/:taskId',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    const changes = parse(schemas.taskUpdate, req.body)
    res.json({ task: updateTask(req.params.taskId, req.user.id, changes) })
  })
)

tasksRouter.post(
  '/tasks/:taskId/move',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    const data = parse(schemas.taskMove, req.body)

    if (data.afterTaskId === req.params.taskId || data.beforeTaskId === req.params.taskId) {
      throw HttpError.badRequest('O sarcină nu poate fi mutată față de ea însăși')
    }

    res.json({ tasks: moveTask(req.params.taskId, req.user.id, data) })
  })
)

tasksRouter.delete(
  '/tasks/:taskId',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    deleteTask(req.params.taskId, req.user.id)
    res.status(204).end()
  })
)

/* ---------------------------------------------------------------
   Etichete
--------------------------------------------------------------- */
tasksRouter.post(
  '/projects/:projectId/labels',
  withProject('editor'),
  asyncHandler(async (req, res) => {
    const data = parse(schemas.label, req.body)
    res.status(201).json({ label: createLabel(req.params.projectId, data) })
  })
)

tasksRouter.delete(
  '/projects/:projectId/labels/:labelId',
  withProject('editor'),
  asyncHandler(async (req, res) => {
    deleteLabel(req.params.projectId, req.params.labelId)
    res.status(204).end()
  })
)

/* ---------------------------------------------------------------
   Comentarii
--------------------------------------------------------------- */
tasksRouter.get(
  '/tasks/:taskId/comments',
  withTask('viewer'),
  asyncHandler(async (req, res) => {
    res.json({ comments: listComments(req.params.taskId) })
  })
)

tasksRouter.post(
  '/tasks/:taskId/comments',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    const { body } = parse(schemas.comment, req.body)
    res.status(201).json({ comments: createComment(req.params.taskId, req.user.id, body) })
  })
)
