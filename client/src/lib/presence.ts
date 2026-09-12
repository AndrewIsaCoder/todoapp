import { onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'

/** O dată pe minut, cât fila este vizibilă. */
const INTERVAL_MS = 60 * 1000

/**
 * Trimite semnalul de prezență: la fiecare schimbare de pagină și apoi o dată
 * pe minut. O filă ascunsă nu raportează nimic, ca „online” să însemne cineva
 * care chiar se uită la aplicație.
 *
 * Eșecurile sunt ignorate — prezența este informativă și nu trebuie să
 * deranjeze utilizatorul cu erori.
 */
export function usePresence() {
  const auth = useAuthStore()
  const route = useRoute()

  let timer: ReturnType<typeof setInterval> | null = null

  const page = () => (typeof route.name === 'string' ? route.name : 'other')

  function send(navigated: boolean) {
    if (!auth.isAuthenticated || document.visibilityState !== 'visible') return
    api.post('/api/auth/heartbeat', { page: page(), navigated }).catch(() => {})
  }

  function start() {
    stop()
    timer = setInterval(() => send(false), INTERVAL_MS)
  }

  function stop() {
    if (timer) clearInterval(timer)
    timer = null
  }

  function onVisibility() {
    if (document.visibilityState === 'visible') send(true)
  }

  watch(
    () => [auth.isAuthenticated, route.name] as const,
    ([authenticated, name], previous) => {
      if (!authenticated) return stop()

      if (!timer) start()
      if (name && name !== previous?.[1]) send(true)
    },
    { immediate: true }
  )

  document.addEventListener('visibilitychange', onVisibility)

  onUnmounted(() => {
    stop()
    document.removeEventListener('visibilitychange', onVisibility)
  })
}
