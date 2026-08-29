import http from 'node:http'
import { createApp } from './app.js'
import { config } from './config.js'
import { initDb } from './db/index.js'
import { attachRealtime } from './realtime/hub.js'

await initDb()

const server = http.createServer(createApp())
await attachRealtime(server)

server.listen(config.port, () => {
  console.log(`API TaskFlow ascultă pe http://localhost:${config.port}`)
  console.log(`WebSocket disponibil pe ws://localhost:${config.port}/ws`)
})

const shutdown = () => {
  server.close(() => process.exit(0))
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
