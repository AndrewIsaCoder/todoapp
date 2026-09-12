import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.js'
import { errorHandler, notFoundHandler } from './middleware/errors.js'
import { adminRouter } from './routes/admin.js'
import { authRouter } from './routes/auth.js'
import { meRouter } from './routes/me.js'
import { projectsRouter } from './routes/projects.js'
import { tasksRouter } from './routes/tasks.js'

/**
 * Servește interfața construită, dacă există `client/dist`.
 *
 * Rutele `/api` au fost deja înregistrate, deci ajung aici doar cererile pentru
 * fișiere sau pentru rutele din browser. Orice cale necunoscută primește
 * `index.html`, ca reîncărcarea pe `/proiecte/<id>` să nu dea 404.
 */
function serveClient(app) {
  const index = path.join(config.clientDir, 'index.html')
  if (!fs.existsSync(index)) return

  app.use(
    express.static(config.clientDir, {
      index: false,
      maxAge: '1y',
      setHeaders: (res, filePath) => {
        // Fișierele cu hash în nume pot fi păstrate în cache; index.html nu.
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache')
      }
    })
  )

  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next()
    res.sendFile(index)
  })
}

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
  app.use('/api/me', meRouter)
  app.use('/api/admin', adminRouter)
  app.use('/api/projects', projectsRouter)
  app.use('/api', tasksRouter)

  serveClient(app)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
