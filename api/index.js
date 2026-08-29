/**
 * Punctul de intrare pentru Vercel.
 *
 * Vercel rulează fiecare cerere într-o funcție fără stare, deci aici nu pornim
 * un server: exportăm aplicația Express, iar platforma o invocă.
 *
 * Sincronizarea prin WebSocket nu este disponibilă în acest mediu — clientul
 * detectează asta și trece automat pe interogare periodică.
 */
import { createApp } from '../server/src/app.js'
import { initDb } from '../server/src/db/index.js'

const ready = initDb()
const app = createApp()

export default async function handler(req, res) {
  await ready
  return app(req, res)
}
