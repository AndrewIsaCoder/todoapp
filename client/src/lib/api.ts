import { apiUrl } from '@/lib/config'
import type { AuthResponse } from '@/types'

const STORAGE_KEY = 'taskflow.session'

interface StoredSession {
  accessToken: string
  refreshToken: string
}

/** Eroare venită de la API, cu codul și detaliile pe câmpuri. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[]
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** Mesajul pentru un anumit câmp de formular, dacă serverul l-a semnalat. */
  fieldError(field: string): string | undefined {
    return this.details?.find((detail) => detail.field === field)?.message
  }
}

let session: StoredSession | null = readSession()

/** Id-ul conexiunii WebSocket curente — serverul îl folosește ca să nu ne trimită propriile evenimente. */
let connectionId: string | null = null

/** Apelat când sesiunea devine invalidă (refresh eșuat). */
let onSessionLost: (() => void) | null = null

function readSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as StoredSession) : null
  } catch {
    return null
  }
}

export function getSession(): StoredSession | null {
  return session
}

export function setSession(next: StoredSession | null): void {
  session = next
  try {
    if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* modul privat sau stocare plină — sesiunea rămâne doar în memorie */
  }
}

export function setConnectionId(id: string | null): void {
  connectionId = id
}

export function onSessionExpired(handler: () => void): void {
  onSessionLost = handler
}

/** O singură cerere de refresh la un moment dat, chiar dacă expiră mai multe apeluri simultan. */
let refreshInFlight: Promise<boolean> | null = null

async function refreshSession(): Promise<boolean> {
  if (!session?.refreshToken) return false

  refreshInFlight ??= (async () => {
    try {
      const response = await fetch(apiUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session?.refreshToken })
      })

      if (!response.ok) {
        setSession(null)
        onSessionLost?.()
        return false
      }

      const data = (await response.json()) as AuthResponse
      setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken })
      return true
    } catch {
      return false
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

interface RequestOptions {
  body?: unknown
  retry?: boolean
}

/**
 * Apel către API cu token-ul curent. Dacă serverul răspunde 401, încearcă o
 * singură dată să reînnoiască sesiunea și repetă cererea.
 */
export async function request<T>(
  method: string,
  path: string,
  { body, retry = true }: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }

  if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`
  if (connectionId) headers['X-Connection-Id'] = connectionId

  const response = await fetch(apiUrl(path), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })

  if (response.status === 401 && retry && session?.refreshToken) {
    const refreshed = await refreshSession()
    if (refreshed) return request<T>(method, path, { body, retry: false })
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  const data = text ? JSON.parse(text) : null

  if (!response.ok) {
    const error = data?.error ?? {}
    throw new ApiError(
      response.status,
      error.code ?? 'unknown',
      error.message ?? 'Cererea a eșuat',
      error.details
    )
  }

  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body }),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path)
}
