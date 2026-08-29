import http from 'node:http'
import { createApp } from './app.js'
import { config } from './config.js'
import { getDb } from './db/index.js'

getDb()

const server = http.createServer(createApp())

server.listen(config.port, () => {
  console.log(`API TaskFlow ascultă pe http://localhost:${config.port}`)
})

const shutdown = () => {
  server.close(() => process.exit(0))
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
