<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '@/components/AppShell.vue'
import { ApiError } from '@/lib/api'
import { formatRelativeTime, PRIORITY_LABELS } from '@/lib/format'
import { ACCENT_OPTIONS, THEME_OPTIONS } from '@/lib/preferences'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import { useTimerStore } from '@/stores/timer'
import { useUiStore } from '@/stores/ui'
import type { Preferences, Priority } from '@/types'

/** Setările contului: aspect, ritmul de lucru, parolă și dispozitive conectate. */
const auth = useAuthStore()
const settings = useSettingsStore()
const timer = useTimerStore()
const ui = useUiStore()
const router = useRouter()

const tabs = [
  { id: 'aspect', label: 'Aspect' },
  { id: 'focus', label: 'Ritm de lucru' },
  { id: 'cont', label: 'Securitate' },
  { id: 'sesiuni', label: 'Dispozitive' }
] as const

const tab = ref<(typeof tabs)[number]['id']>('aspect')

const preferences = computed(() => settings.preferences)

const password = reactive({ currentPassword: '', newPassword: '', repeat: '' })
const passwordErrors = ref<Record<string, string>>({})
const savingPassword = ref(false)

onMounted(() => auth.fetchSessions())

/** Orice schimbare se salvează imediat — nu există buton de confirmare. */
async function set<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  try {
    await settings.update({ [key]: value } as Partial<Preferences>)
  } catch {
    ui.error('Preferința nu a putut fi salvată')
  }
}

const durations = [
  { key: 'focusMinutes' as const, label: 'Sesiune de concentrare', min: 5, max: 120, unit: 'minute' },
  { key: 'shortBreakMinutes' as const, label: 'Pauză scurtă', min: 1, max: 60, unit: 'minute' },
  { key: 'longBreakMinutes' as const, label: 'Pauză lungă', min: 5, max: 60, unit: 'minute' },
  { key: 'roundsBeforeLongBreak' as const, label: 'Runde până la pauza lungă', min: 2, max: 8, unit: 'runde' }
]

const toggles = [
  { key: 'autoStartBreaks' as const, label: 'Pornește pauzele automat', hint: 'După fiecare sesiune de concentrare.' },
  { key: 'autoStartFocus' as const, label: 'Pornește sesiunea următoare automat', hint: 'După ce se termină pauza.' },
  { key: 'soundEnabled' as const, label: 'Semnal sonor', hint: 'Trei note scurte la finalul fiecărei faze.' }
]

async function toggleNotifications() {
  if (preferences.value.desktopNotifications) {
    await set('desktopNotifications', false)
    return
  }

  const granted = await timer.requestNotifications()
  await set('desktopNotifications', granted)
  if (!granted) ui.error('Browserul nu a permis notificările')
}

async function submitPassword() {
  passwordErrors.value = {}

  if (password.newPassword !== password.repeat) {
    passwordErrors.value.repeat = 'Cele două parole nu coincid'
    return
  }

  savingPassword.value = true
  try {
    await auth.changePassword({
      currentPassword: password.currentPassword,
      newPassword: password.newPassword
    })
    password.currentPassword = ''
    password.newPassword = ''
    password.repeat = ''
    ui.success('Parola a fost schimbată. Celelalte dispozitive au fost deconectate.')
  } catch (error) {
    if (error instanceof ApiError) {
      for (const detail of error.details ?? []) passwordErrors.value[detail.field] = detail.message
      if (!error.details?.length) ui.error(error.message)
    } else {
      ui.error('Parola nu a putut fi schimbată')
    }
  } finally {
    savingPassword.value = false
  }
}

async function revoke(sessionId: string) {
  try {
    await auth.revokeSession(sessionId)
    ui.success('Dispozitivul a fost deconectat')
  } catch {
    ui.error('Sesiunea nu a putut fi închisă')
  }
}

async function logout() {
  await auth.logout()
  router.push('/autentificare')
}

const priorities: Priority[] = ['High', 'Medium', 'Low']
</script>

<template>
  <AppShell>
    <div class="page">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="page-head">
        <div>
          <p class="eyebrow">Cont</p>
          <h1 class="page-title">Setări</h1>
          <p class="page-sub">Modificările se salvează pe loc, în contul tău.</p>
        </div>

        <RouterLink class="btn btn--outline" to="/profil">Profilul meu</RouterLink>
      </header>

      <nav class="tabs">
        <button
          v-for="item in tabs"
          :key="item.id"
          type="button"
          class="tabs__item"
          :class="{ 'tabs__item--active': tab === item.id }"
          @click="tab = item.id"
        >
          {{ item.label }}
        </button>
      </nav>

      <!-- Aspect -->
      <section v-if="tab === 'aspect'" class="stack">
        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Temă</p>
            <p class="row__hint">
              {{ THEME_OPTIONS.find((option) => option.value === preferences.theme)?.hint }}
            </p>
          </div>
          <div class="segmented">
            <button
              v-for="option in THEME_OPTIONS"
              :key="option.value"
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.theme === option.value }"
              @click="set('theme', option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Accent</p>
            <p class="row__hint">Culoarea butoanelor și a evidențierilor.</p>
          </div>
          <div class="accents">
            <button
              v-for="option in ACCENT_OPTIONS"
              :key="option.value"
              type="button"
              class="accents__item"
              :class="{ 'accents__item--active': preferences.accent === option.value }"
              :style="{ background: option.color }"
              :title="option.label"
              @click="set('accent', option.value)"
            >
              <span class="sr-only">{{ option.label }}</span>
            </button>
          </div>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Densitate</p>
            <p class="row__hint">Cât spațiu au rândurile din liste.</p>
          </div>
          <div class="segmented">
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.density === 'comfortable' }"
              @click="set('density', 'comfortable')"
            >
              Confortabil
            </button>
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.density === 'compact' }"
              @click="set('density', 'compact')"
            >
              Compact
            </button>
          </div>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Prima zi a săptămânii</p>
            <p class="row__hint">Se aplică în calendar.</p>
          </div>
          <div class="segmented">
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.weekStart === 'monday' }"
              @click="set('weekStart', 'monday')"
            >
              Luni
            </button>
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.weekStart === 'sunday' }"
              @click="set('weekStart', 'sunday')"
            >
              Duminică
            </button>
          </div>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Pagina de start</p>
            <p class="row__hint">Unde ajungi după autentificare.</p>
          </div>
          <div class="segmented">
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.landing === 'dashboard' }"
              @click="set('landing', 'dashboard')"
            >
              Panou
            </button>
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.landing === 'today' }"
              @click="set('landing', 'today')"
            >
              Azi
            </button>
            <button
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.landing === 'projects' }"
              @click="set('landing', 'projects')"
            >
              Proiecte
            </button>
          </div>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Prioritate implicită</p>
            <p class="row__hint">Pentru sarcinile adăugate rapid.</p>
          </div>
          <div class="segmented">
            <button
              v-for="priority in priorities"
              :key="priority"
              type="button"
              class="segmented__item"
              :class="{ 'segmented__item--active': preferences.defaultPriority === priority }"
              @click="set('defaultPriority', priority)"
            >
              {{ PRIORITY_LABELS[priority] }}
            </button>
          </div>
        </div>
      </section>

      <!-- Ritm de lucru -->
      <section v-else-if="tab === 'focus'" class="stack">
        <div v-for="duration in durations" :key="duration.key" class="tile row">
          <div class="row__text">
            <p class="row__label">{{ duration.label }}</p>
            <p class="row__hint">{{ preferences[duration.key] }} {{ duration.unit }}</p>
          </div>
          <input
            class="slider"
            type="range"
            :min="duration.min"
            :max="duration.max"
            :value="preferences[duration.key]"
            :aria-label="duration.label"
            @change="set(duration.key, Number(($event.target as HTMLInputElement).value))"
          />
        </div>

        <div v-for="item in toggles" :key="item.key" class="tile row">
          <div class="row__text">
            <p class="row__label">{{ item.label }}</p>
            <p class="row__hint">{{ item.hint }}</p>
          </div>
          <button
            type="button"
            class="switch"
            :class="{ 'switch--on': preferences[item.key] }"
            :aria-pressed="preferences[item.key]"
            @click="set(item.key, !preferences[item.key])"
          >
            <span class="sr-only">{{ item.label }}</span>
          </button>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Notificări de sistem</p>
            <p class="row__hint">Un mesaj în afara filei când se termină o sesiune.</p>
          </div>
          <button
            type="button"
            class="switch"
            :class="{ 'switch--on': preferences.desktopNotifications }"
            :aria-pressed="preferences.desktopNotifications"
            @click="toggleNotifications"
          >
            <span class="sr-only">Notificări de sistem</span>
          </button>
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Obiectiv zilnic</p>
            <p class="row__hint">{{ preferences.dailyGoal }} sarcini finalizate pe zi</p>
          </div>
          <input
            class="slider"
            type="range"
            min="1"
            max="20"
            :value="preferences.dailyGoal"
            aria-label="Obiectiv zilnic"
            @change="set('dailyGoal', Number(($event.target as HTMLInputElement).value))"
          />
        </div>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Obiectiv săptămânal de concentrare</p>
            <p class="row__hint">{{ preferences.weeklyFocusGoal }} minute pe săptămână</p>
          </div>
          <input
            class="slider"
            type="range"
            min="30"
            max="1500"
            step="30"
            :value="preferences.weeklyFocusGoal"
            aria-label="Obiectiv săptămânal"
            @change="set('weeklyFocusGoal', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
      </section>

      <!-- Securitate -->
      <section v-else-if="tab === 'cont'" class="stack">
        <form class="tile form" @submit.prevent="submitPassword">
          <p class="row__label">Schimbă parola</p>
          <p class="row__hint">
            Celelalte dispozitive vor fi deconectate; sesiunea curentă rămâne deschisă.
          </p>

          <div class="field">
            <label class="field__label" for="current">Parola actuală</label>
            <input
              id="current"
              v-model="password.currentPassword"
              class="input"
              :class="{ 'input--invalid': passwordErrors.currentPassword }"
              type="password"
              autocomplete="current-password"
              required
            />
            <p v-if="passwordErrors.currentPassword" class="form-error">
              {{ passwordErrors.currentPassword }}
            </p>
          </div>

          <div class="field">
            <label class="field__label" for="next">Parola nouă</label>
            <input
              id="next"
              v-model="password.newPassword"
              class="input"
              :class="{ 'input--invalid': passwordErrors.newPassword }"
              type="password"
              autocomplete="new-password"
              minlength="8"
              required
            />
            <p v-if="passwordErrors.newPassword" class="form-error">
              {{ passwordErrors.newPassword }}
            </p>
          </div>

          <div class="field">
            <label class="field__label" for="repeat">Repetă parola nouă</label>
            <input
              id="repeat"
              v-model="password.repeat"
              class="input"
              :class="{ 'input--invalid': passwordErrors.repeat }"
              type="password"
              autocomplete="new-password"
              required
            />
            <p v-if="passwordErrors.repeat" class="form-error">{{ passwordErrors.repeat }}</p>
          </div>

          <button class="btn btn--primary" type="submit" :disabled="savingPassword">
            {{ savingPassword ? 'Se salvează…' : 'Schimbă parola' }}
          </button>
        </form>

        <div class="tile row">
          <div class="row__text">
            <p class="row__label">Ieși din cont</p>
            <p class="row__hint">Închide sesiunea de pe acest dispozitiv.</p>
          </div>
          <button class="btn btn--danger" type="button" @click="logout">Ieși din cont</button>
        </div>
      </section>

      <!-- Dispozitive -->
      <section v-else class="stack">
        <div class="tile">
          <p class="row__label">Sesiuni active</p>
          <p class="row__hint">Fiecare autentificare apare aici până la ieșire sau expirare.</p>

          <ul class="sessions">
            <li v-for="session in auth.sessions" :key="session.id" class="sessions__item">
              <div>
                <p class="sessions__device">
                  {{ session.device }}
                  <span v-if="session.current" class="pill">acest dispozitiv</span>
                </p>
                <p class="row__hint">Conectat {{ formatRelativeTime(session.createdAt) }}</p>
              </div>

              <button
                v-if="!session.current"
                type="button"
                class="btn btn--danger"
                @click="revoke(session.id)"
              >
                Deconectează
              </button>
            </li>

            <li v-if="!auth.sessions.length" class="muted">Nicio sesiune activă.</li>
          </ul>
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  margin-bottom: calc(var(--step) * 2);
  border-bottom: 1px solid var(--border);
}

.tabs__item {
  padding: 8px 12px;
  border-bottom: 2px solid transparent;
  color: var(--text-soft);
  font-size: 13px;
  font-weight: 500;
  transition: color 0.18s var(--ease), border-color 0.18s var(--ease);
}

.tabs__item:hover {
  color: var(--text);
}

.tabs__item--active {
  color: var(--text);
  border-bottom-color: var(--accent);
}

.stack {
  display: flex;
  flex-direction: column;
  gap: var(--step);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--step) * 2);
}

.row__text {
  min-width: 0;
}

.row__label {
  font-size: 14px;
  font-weight: 500;
}

.row__hint {
  margin-top: 2px;
  color: var(--text-faint);
  font-size: 12px;
}

.accents {
  display: flex;
  gap: 6px;
}

.accents__item {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  opacity: 0.5;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.accents__item:hover {
  opacity: 0.8;
}

.accents__item--active {
  opacity: 1;
  transform: scale(1.15);
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--border-strong);
}

.slider {
  width: 190px;
  flex-shrink: 0;
  accent-color: var(--accent);
}

.form {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
}

.form .btn {
  align-self: flex-start;
}

.sessions {
  list-style: none;
  margin-top: var(--step);
  display: flex;
  flex-direction: column;
}

.sessions__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  padding: var(--step) 0;
  border-top: 1px solid var(--border);
}

.sessions__device {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .row {
    flex-direction: column;
    align-items: flex-start;
  }

  .slider {
    width: 100%;
  }
}
</style>
