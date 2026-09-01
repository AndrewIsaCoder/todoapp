<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppAvatar from '@/components/AppAvatar.vue'
import AppShell from '@/components/AppShell.vue'
import StatTile from '@/components/StatTile.vue'
import { ApiError } from '@/lib/api'
import { formatDuration, formatRelativeTime } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useWorkspaceStore } from '@/stores/workspace'

/** Datele publice ale contului: nume, rol, descriere, avatar. */
const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const form = reactive({
  name: '',
  roleTitle: '',
  bio: '',
  timezone: '',
  avatarHue: 0
})

const saving = ref(false)
const fieldErrors = ref<Record<string, string>>({})

/** Nuanțe pregătite, ca alegerea avatarului să nu ceară un cursor precis. */
const hues = [0, 25, 45, 90, 140, 175, 205, 250, 285, 320]

function fill() {
  const user = auth.user
  if (!user) return

  form.name = user.name
  form.roleTitle = user.roleTitle
  form.bio = user.bio
  form.timezone = user.timezone
  form.avatarHue = user.avatarHue
}

onMounted(async () => {
  fill()
  if (!workspace.overview) await workspace.fetchOverview()
})

const changed = computed(() => {
  const user = auth.user
  if (!user) return false

  return (
    form.name !== user.name ||
    form.roleTitle !== user.roleTitle ||
    form.bio !== user.bio ||
    form.timezone !== user.timezone ||
    form.avatarHue !== user.avatarHue
  )
})

const memberSince = computed(() =>
  auth.user ? formatRelativeTime(auth.user.createdAt) : ''
)

const counts = computed(() => workspace.overview?.counts)

async function save() {
  saving.value = true
  fieldErrors.value = {}

  try {
    await auth.updateProfile({
      name: form.name.trim(),
      roleTitle: form.roleTitle.trim(),
      bio: form.bio.trim(),
      timezone: form.timezone.trim(),
      avatarHue: form.avatarHue
    })
    ui.success('Profilul a fost salvat')
  } catch (error) {
    if (error instanceof ApiError) {
      for (const detail of error.details ?? []) fieldErrors.value[detail.field] = detail.message
      ui.error(error.message)
    } else {
      ui.error('Profilul nu a putut fi salvat')
    }
  } finally {
    saving.value = false
  }
}

/** Preia fusul orar din browser, ca să nu fie scris de mână. */
function detectTimezone() {
  form.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
}
</script>

<template>
  <AppShell>
    <div class="page">
      <button type="button" class="drawer-toggle btn btn--outline" @click="ui.toggleSidebar(true)">
        Meniu
      </button>

      <header class="hero tile">
        <AppAvatar :name="form.name || auth.user?.name || ''" :hue="form.avatarHue" :size="64" />

        <div class="hero__text">
          <h1 class="page-title">{{ form.name || auth.user?.name }}</h1>
          <p class="page-sub">
            {{ form.roleTitle || 'Fără funcție completată' }} · {{ auth.user?.email }}
          </p>
          <p class="muted">Cont creat {{ memberSince }}</p>
        </div>

        <RouterLink class="btn btn--outline" to="/setari">Setări</RouterLink>
      </header>

      <ul class="tiles">
        <li>
          <StatTile label="Sarcini deschise" :value="counts?.open ?? 0" hint="în toate proiectele" />
        </li>
        <li>
          <StatTile label="Alocate ție" :value="counts?.assigned ?? 0" hint="ai responsabilitatea" />
        </li>
        <li>
          <StatTile
            label="Timp de concentrare"
            :value="formatDuration(workspace.overview?.focus.weekSeconds ?? 0)"
            hint="în ultimele 7 zile"
          />
        </li>
        <li>
          <StatTile
            label="Serie"
            :value="workspace.overview?.streak ?? 0"
            tone="accent"
            hint="zile la rând"
          />
        </li>
      </ul>

      <section class="section">
        <div class="section__head">
          <h2 class="section__title">Datele tale</h2>
        </div>

        <form class="tile form" @submit.prevent="save">
          <div class="form__row">
            <div class="field">
              <label class="field__label" for="name">Nume</label>
              <input
                id="name"
                v-model="form.name"
                class="input"
                :class="{ 'input--invalid': fieldErrors.name }"
                maxlength="60"
                required
              />
              <p v-if="fieldErrors.name" class="form-error">{{ fieldErrors.name }}</p>
            </div>

            <div class="field">
              <label class="field__label" for="role">Funcție</label>
              <input
                id="role"
                v-model="form.roleTitle"
                class="input"
                maxlength="60"
                placeholder="Product Manager"
              />
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="bio">Despre tine</label>
            <textarea
              id="bio"
              v-model="form.bio"
              class="input bio"
              rows="3"
              maxlength="280"
              placeholder="O propoziție pe care o văd colegii din echipă."
            />
            <p class="muted">{{ form.bio.length }}/280</p>
          </div>

          <div class="field">
            <label class="field__label" for="timezone">Fus orar</label>
            <div class="timezone">
              <input
                id="timezone"
                v-model="form.timezone"
                class="input"
                maxlength="60"
                placeholder="Europe/Bucharest"
              />
              <button type="button" class="btn btn--outline" @click="detectTimezone">
                Detectează
              </button>
            </div>
          </div>

          <div class="field">
            <span class="field__label">Culoarea avatarului</span>
            <div class="hues">
              <button
                v-for="hue in hues"
                :key="hue"
                type="button"
                class="hues__item"
                :class="{ 'hues__item--active': form.avatarHue === hue }"
                :style="{ background: `hsl(${hue} 62% 52%)` }"
                :title="`Nuanța ${hue}`"
                @click="form.avatarHue = hue"
              />
              <input
                v-model.number="form.avatarHue"
                class="hues__slider"
                type="range"
                min="0"
                max="359"
                aria-label="Nuanța avatarului"
              />
            </div>
          </div>

          <div class="form__actions">
            <button class="btn btn--primary" type="submit" :disabled="!changed || saving">
              {{ saving ? 'Se salvează…' : 'Salvează profilul' }}
            </button>
            <button
              v-if="changed"
              class="btn btn--ghost"
              type="button"
              @click="fill"
            >
              Renunță la modificări
            </button>
          </div>
        </form>
      </section>
    </div>
  </AppShell>
</template>

<style scoped>
.drawer-toggle {
  display: none;
  margin-bottom: calc(var(--step) * 2);
}

.hero {
  display: flex;
  align-items: center;
  gap: calc(var(--step) * 2);
  margin-bottom: calc(var(--step) * 3);
  padding: calc(var(--step) * 3);
}

.hero__text {
  flex: 1;
  min-width: 0;
}

.form {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
  padding: calc(var(--step) * 3);
}

.form__row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: calc(var(--step) * 2);
}

.bio {
  resize: vertical;
  line-height: 1.5;
}

.timezone {
  display: flex;
  gap: var(--step);
}

.hues {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.hues__item {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  opacity: 0.55;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.hues__item:hover {
  opacity: 0.85;
}

.hues__item--active {
  opacity: 1;
  transform: scale(1.15);
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--text-faint);
}

.hues__slider {
  flex: 1;
  min-width: 140px;
  margin-left: var(--step);
  accent-color: var(--accent);
}

.form__actions {
  display: flex;
  gap: var(--step);
}

@media (max-width: 900px) {
  .drawer-toggle {
    display: inline-flex;
  }

  .hero {
    flex-wrap: wrap;
  }
}
</style>
