/**
 * Adresa API-ului.
 *
 * În dezvoltare rămâne goală: Vite face proxy pentru `/api` și `/ws` către
 * `localhost:3001`. În producție, când clientul este servit de alt host decât
 * API-ul (de exemplu clientul pe Vercel și serverul pe Railway/Render), se
 * setează `VITE_API_URL` la momentul build-ului.
 */
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

/** Adresa completă pentru o rută HTTP a API-ului. */
export const apiUrl = (path: string): string => `${API_BASE}${path}`

/** Adresa WebSocket, derivată din API_BASE sau din originea curentă. */
export function socketUrl(path: string): string {
  if (API_BASE) return `${API_BASE.replace(/^http/, 'ws')}${path}`

  const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${location.host}${path}`
}
