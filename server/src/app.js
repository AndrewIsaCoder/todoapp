import express from 'express'
import { config } from './config.js'
import { errorHandler, notFoundHandler } from './middleware/errors.js'
import { authRouter } from './routes/auth.js'
import { projectsRouter } from './routes/projects.js'
import { tasksRouter } from './routes/tasks.js'

/** Construiește aplicația Express (fără să pornească serverul). */
export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use(express.json({ limit: '256kb' }))

  // CORS pentru clientul de dezvoltare care rulează pe alt port.
  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (origin && config.clientOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', env: config.env, time: new Date().toISOString() })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/projects', projectsRouter)
  app.use('/api', tasksRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
