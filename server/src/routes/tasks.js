import { Router } from 'express'
import { asyncHandler, HttpError } from '../lib/errors.js'
import { parse, schemas } from '../lib/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { requireMembership } from '../services/projects.js'
import { publish } from '../realtime/hub.js'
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

/** Id-ul conexiunii care a inițiat cererea, ca să nu îi trimitem propriul eveniment înapoi. */
const origin = (req) => ({ exceptConnectionId: req.headers['x-connection-id'] })

/** Verifică accesul la proiectul din URL și reține rolul pentru handlerele următoare. */
const withProject = (minimumRole) =>
  asyncHandler(async (req, res, next) => {
    req.project = await requireMembership(req.params.projectId, req.user.id, minimumRole)
    next()
  })

/** Pentru rutele care pornesc de la un task: deducem proiectul din task. */
const withTask = (minimumRole) =>
  asyncHandler(async (req, res, next) => {
    const task = await getTask(req.params.taskId)
    req.project = await requireMembership(task.projectId, req.user.id, minimumRole)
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
      tasks: await listTasks(req.params.projectId),
      labels: await listLabels(req.params.projectId)
    })
  })
)

tasksRouter.post(
  '/projects/:projectId/tasks',
  withProject('editor'),
  asyncHandler(async (req, res) => {
    const data = parse(schemas.task, req.body)
    const task = await createTask(req.params.projectId, req.user.id, data)

    publish(req.params.projectId, 'task.created', { task }, origin(req))
    res.status(201).json({ task })
  })
)

tasksRouter.patch(
  '/tasks/:taskId',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    const changes = parse(schemas.taskUpdate, req.body)
    const task = await updateTask(req.params.taskId, req.user.id, changes)

    publish(task.projectId, 'task.updated', { task }, origin(req))
    res.json({ task })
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

    const tasks = await moveTask(req.params.taskId, req.user.id, data)

    publish(req.task.projectId, 'tasks.reordered', { tasks }, origin(req))
    res.json({ tasks })
  })
)

tasksRouter.delete(
  '/tasks/:taskId',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    await deleteTask(req.params.taskId, req.user.id)

    publish(req.task.projectId, 'task.deleted', { taskId: req.params.taskId }, origin(req))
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
    const label = await createLabel(req.params.projectId, data)

    publish(
      req.params.projectId,
      'labels.changed',
      { labels: await listLabels(req.params.projectId) },
      origin(req)
    )
    res.status(201).json({ label })
  })
)

tasksRouter.delete(
  '/projects/:projectId/labels/:labelId',
  withProject('editor'),
  asyncHandler(async (req, res) => {
    await deleteLabel(req.params.projectId, req.params.labelId)

    publish(
      req.params.projectId,
      'labels.changed',
      { labels: await listLabels(req.params.projectId) },
      origin(req)
    )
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
    res.json({ comments: await listComments(req.params.taskId) })
  })
)

tasksRouter.post(
  '/tasks/:taskId/comments',
  withTask('editor'),
  asyncHandler(async (req, res) => {
    const { body } = parse(schemas.comment, req.body)
    const comments = await createComment(req.params.taskId, req.user.id, body)

    publish(
      req.task.projectId,
      'comments.changed',
      { taskId: req.params.taskId, comments },
      origin(req)
    )
    res.status(201).json({ comments })
  })
)
