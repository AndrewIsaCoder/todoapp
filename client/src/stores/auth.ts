import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, getSession, onSessionExpired, setSession } from '@/lib/api'
import { DEFAULT_PREFERENCES } from '@/lib/preferences'
import type { AuthResponse, Preferences, SessionInfo, User } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const loading = ref(false)
  /** Cât timp verificăm sesiunea salvată, nu știm încă dacă utilizatorul e conectat. */
  const initialising = ref(true)

  const sessions = ref<SessionInfo[]>([])

  const isAuthenticated = computed(() => user.value !== null)

  /** Preferințele contului, sau cele implicite cât timp nu știm cine e utilizatorul. */
  const preferences = computed<Preferences>(() => user.value?.preferences ?? DEFAULT_PREFERENCES)

  /** Contul nou care nu a trecut încă prin ghidul de bun venit. */
  const needsWelcome = computed(() => user.value !== null && !user.value.onboardedAt)

  function applyAuth(data: AuthResponse): User {
    setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken })
    user.value = data.user
    return data.user
  }

  async function register(payload: { email: string; name: string; password: string }) {
    loading.value = true
    try {
      return applyAuth(await api.post<AuthResponse>('/api/auth/register', payload))
    } finally {
      loading.value = false
    }
  }

  async function login(payload: { email: string; password: string }) {
    loading.value = true
    try {
      return applyAuth(await api.post<AuthResponse>('/api/auth/login', payload))
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    const refreshToken = getSession()?.refreshToken
    setSession(null)
    user.value = null

    if (refreshToken) {
      try {
        await api.post('/api/auth/logout', { refreshToken })
      } catch {
        /* sesiunea este oricum ștearsă local */
      }
    }
  }

  /** Restaurează sesiunea salvată la pornirea aplicației. */
  async function restore() {
    if (!getSession()) {
      initialising.value = false
      return
    }

    try {
      const data = await api.get<{ user: User }>('/api/auth/me')
      user.value = data.user
    } catch {
      setSession(null)
      user.value = null
    } finally {
      initialising.value = false
    }
  }

  /* ---------------------------------------------------------------
     Profil, preferințe, securitate
  --------------------------------------------------------------- */
  async function updateProfile(changes: Partial<Pick<User, 'name' | 'roleTitle' | 'bio' | 'timezone' | 'avatarHue'>>) {
    const data = await api.patch<{ user: User }>('/api/auth/me', changes)
    user.value = data.user
    return data.user
  }

  /** Trimite doar preferințele schimbate; serverul le îmbină peste cele existente. */
  async function savePreferences(patch: Partial<Preferences>) {
    if (user.value) user.value = { ...user.value, preferences: { ...user.value.preferences, ...patch } }

    const data = await api.patch<{ preferences: Preferences }>('/api/auth/preferences', patch)
    if (user.value) user.value = { ...user.value, preferences: data.preferences }

    return data.preferences
  }

  async function changePassword(payload: { currentPassword: string; newPassword: string }) {
    const data = await api.post<{ sessions: SessionInfo[] }>('/api/auth/password', payload)
    sessions.value = data.sessions
  }

  /** Închide ghidul de bun venit și reține că a fost parcurs. */
  async function completeWelcome() {
    const data = await api.post<{ user: User }>('/api/auth/onboarding', { completed: true })
    user.value = data.user
  }

  async function fetchSessions() {
    const data = await api.get<{ sessions: SessionInfo[] }>('/api/auth/sessions')
    sessions.value = data.sessions
  }

  async function revokeSession(sessionId: string) {
    const data = await api.delete<{ sessions: SessionInfo[] }>(`/api/auth/sessions/${sessionId}`)
    sessions.value = data.sessions
  }

  onSessionExpired(() => {
    user.value = null
  })

  return {
    user,
    loading,
    initialising,
    sessions,
    isAuthenticated,
    preferences,
    needsWelcome,
    register,
    login,
    logout,
    restore,
    updateProfile,
    savePreferences,
    changePassword,
    completeWelcome,
    fetchSessions,
    revokeSession
  }
})
