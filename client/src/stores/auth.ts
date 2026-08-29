import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, getSession, onSessionExpired, setSession } from '@/lib/api'
import type { AuthResponse, User } from '@/types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const loading = ref(false)
  /** Cât timp verificăm sesiunea salvată, nu știm încă dacă utilizatorul e conectat. */
  const initialising = ref(true)

  const isAuthenticated = computed(() => user.value !== null)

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

  onSessionExpired(() => {
    user.value = null
  })

  return { user, loading, initialising, isAuthenticated, register, login, logout, restore }
})
