import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { cachePreferences, readCachedPreferences } from '@/lib/preferences'
import { useAuthStore } from '@/stores/auth'
import type { Preferences } from '@/types'

/**
 * Aspectul aplicației.
 *
 * Preferințele sunt salvate în cont, dar sunt ținute și local: la deschidere
 * tema se aplică imediat, fără să aștepte răspunsul serverului, iar paginile de
 * autentificare arată la fel ca restul aplicației.
 */
export const useSettingsStore = defineStore('settings', () => {
  const auth = useAuthStore()

  const cached = ref<Preferences>(readCachedPreferences())

  /** Contul are prioritate; până se încarcă, folosim ultima variantă cunoscută. */
  const preferences = computed<Preferences>(() => auth.user?.preferences ?? cached.value)

  // `matchMedia` lipsește în medii fără browser complet (teste, unele webview-uri).
  const media =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null
  const systemDark = ref(media?.matches ?? false)
  media?.addEventListener('change', (event) => (systemDark.value = event.matches))

  /** Tema efectivă, cu „ca sistemul” rezolvată. */
  const resolvedTheme = computed<'light' | 'dark'>(() => {
    if (preferences.value.theme === 'system') return systemDark.value ? 'dark' : 'light'
    return preferences.value.theme
  })

  const isDark = computed(() => resolvedTheme.value === 'dark')

  /** Scrie preferințele în atributele elementului rădăcină, de unde le citește CSS-ul. */
  function apply() {
    if (typeof document === 'undefined') return
    const root = document.documentElement

    // Fără atribut, foaia de stil urmează preferința sistemului.
    if (preferences.value.theme === 'system') delete root.dataset.theme
    else root.dataset.theme = preferences.value.theme

    root.dataset.accent = preferences.value.accent
    root.dataset.density = preferences.value.density
    root.style.colorScheme = resolvedTheme.value
  }

  watch(
    preferences,
    (value) => {
      // Copia locală se împrospătează doar din cont: altfel am rescrie chiar
      // sursa pe care o urmărim, iar watcher-ul s-ar declanșa la nesfârșit.
      if (auth.user) cached.value = { ...value }
      cachePreferences(value)
      apply()
    },
    { immediate: true, deep: true }
  )

  watch(resolvedTheme, apply)

  /** Schimbă una sau mai multe preferințe. Se salvează în cont dacă există unul. */
  async function update(patch: Partial<Preferences>) {
    cached.value = { ...preferences.value, ...patch }
    cachePreferences(cached.value)
    apply()

    if (auth.isAuthenticated) await auth.savePreferences(patch)
  }

  const toggleTheme = () => update({ theme: isDark.value ? 'light' : 'dark' })

  return { preferences, resolvedTheme, isDark, systemDark, apply, update, toggleTheme }
})
