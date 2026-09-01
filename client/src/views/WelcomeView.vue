<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAvatar from '@/components/AppAvatar.vue'
import { api } from '@/lib/api'
import { isoDateIn } from '@/lib/format'
import { ACCENT_OPTIONS, LANDING_ROUTES, THEME_OPTIONS } from '@/lib/preferences'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import type { ProjectColor } from '@/types'

/**
 * Ghidul de bun venit.
 *
 * Rulează o singură dată, la prima intrare în cont: strânge datele de profil,
 * aspectul, ritmul de lucru și creează primul proiect. Fiecare pas salvează
 * imediat ce a strâns, deci un abandon la jumătate nu pierde nimic.
 */
const auth = useAuthStore()
const projects = useProjectsStore()
const settings = useSettingsStore()
const ui = useUiStore()
const router = useRouter()

const STEPS = [
  { id: 'intro', title: 'Bun venit' },
  { id: 'profil', title: 'Profil' },
  { id: 'aspect', title: 'Aspect' },
  { id: 'ritm', title: 'Ritm' },
  { id: 'proiect', title: 'Primul proiect' },
  { id: 'gata', title: 'Gata' }
] as const

const step = ref(0)
const busy = ref(false)

const profile = reactive({
  roleTitle: '',
  bio: '',
  avatarHue: auth.user?.avatarHue ?? 0
})

const project = reactive({
  name: '',
  color: 'sky' as ProjectColor,
  template: 'work' as keyof typeof TEMPLATES
})

const hues = [0, 25, 45, 90, 140, 175, 205, 250, 285, 320]
const colors: ProjectColor[] = ['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']

/** Ritmuri gata făcute, ca nimeni să nu trebuiască să știe ce e un pomodoro. */
const RHYTHMS = [
  { id: 'classic', label: 'Clasic', hint: '25 / 5 minute', focus: 25, short: 5, long: 20, rounds: 4 },
  { id: 'long', label: 'Blocuri lungi', hint: '50 / 10 minute', focus: 50, short: 10, long: 25, rounds: 3 },
  { id: 'light', label: 'Reprize scurte', hint: '15 / 5 minute', focus: 15, short: 5, long: 15, rounds: 4 }
]

/** Proiecte de pornire, cu câteva sarcini care arată la ce e bună aplicația. */
const TEMPLATES = {
  work: {
    label: 'Muncă',
    name: 'Sprintul curent',
    color: 'sky' as ProjectColor,
    tasks: [
      { title: 'Stabilește obiectivul săptămânii', priority: 'High', due: 0, estimate: 30 },
      { title: 'Pregătește ședința de echipă', priority: 'Medium', due: 1, estimate: 45 },
      { title: 'Revizuiește lista de restanțe', priority: 'Low', due: 3, estimate: 60 }
    ]
  },
  personal: {
    label: 'Personal',
    name: 'Viața de zi cu zi',
    color: 'emerald' as ProjectColor,
    tasks: [
      { title: 'Fă cumpărăturile pentru săptămână', priority: 'Medium', due: 0, estimate: 60 },
      { title: 'Programează o plimbare lungă', priority: 'Low', due: 2, estimate: 90 },
      { title: 'Sună un prieten', priority: 'Low', due: 4, estimate: 20 }
    ]
  },
  study: {
    label: 'Studiu',
    name: 'Plan de învățare',
    color: 'violet' as ProjectColor,
    tasks: [
      { title: 'Alege materialul pentru săptămâna asta', priority: 'High', due: 0, estimate: 25 },
      { title: 'Două sesiuni de recapitulare', priority: 'Medium', due: 2, estimate: 50 },
      { title: 'Rezolvă exercițiile din capitolul curent', priority: 'Medium', due: 5, estimate: 90 }
    ]
  }
} as const

/** Aceleași șabloane, ca listă — obiectele din `v-for` pierd tipul cheii. */
const templateList = (Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).map((id) => ({
  id,
  ...TEMPLATES[id]
}))

onMounted(() => {
  if (!projects.loaded) projects.fetchAll()
})

const firstName = computed(() => auth.user?.name?.split(' ')[0] ?? '')
const current = computed(() => STEPS[step.value])
const isLast = computed(() => step.value === STEPS.length - 1)
const hasProjects = computed(() => projects.items.length > 0)

const rhythmId = computed(() => {
  const preferences = settings.preferences
  return (
    RHYTHMS.find(
      (rhythm) => rhythm.focus === preferences.focusMinutes && rhythm.short === preferences.shortBreakMinutes
    )?.id ?? 'custom'
  )
})

function selectTemplate(key: keyof typeof TEMPLATES) {
  project.template = key
  project.name = TEMPLATES[key].name
  project.color = TEMPLATES[key].color
}

selectTemplate('work')

async function applyRhythm(rhythm: (typeof RHYTHMS)[number]) {
  await settings.update({
    focusMinutes: rhythm.focus,
    shortBreakMinutes: rhythm.short,
    longBreakMinutes: rhythm.long,
    roundsBeforeLongBreak: rhythm.rounds
  })
}

/** Salvează ce a strâns pasul curent, apoi avansează. */
async function next() {
  busy.value = true

  try {
    if (current.value.id === 'profil') {
      await auth.updateProfile({
        roleTitle: profile.roleTitle.trim(),
        bio: profile.bio.trim(),
        avatarHue: profile.avatarHue
      })
    }

    if (current.value.id === 'proiect' && !hasProjects.value && project.name.trim()) {
      await createStarterProject()
    }

    if (isLast.value) return finish()
    step.value += 1
  } catch {
    ui.error('Ceva nu a mers. Poți relua pasul sau sări peste el.')
  } finally {
    busy.value = false
  }
}

function back() {
  if (step.value > 0) step.value -= 1
}

async function createStarterProject() {
  const created = await projects.create({ name: project.name.trim(), color: project.color })
  const template = TEMPLATES[project.template]

  // Sarcinile se adaugă una câte una, ca ordinea din șablon să se păstreze.
  for (const task of template.tasks) {
    await api.post(`/api/projects/${created.id}/tasks`, {
      title: task.title,
      priority: task.priority,
      dueDate: isoDateIn(task.due),
      estimateMinutes: task.estimate
    })
  }

  await projects.fetchAll()
  return created
}

/** Marchează ghidul ca parcurs și deschide aplicația. */
async function finish() {
  try {
    await auth.completeWelcome()
  } catch {
    /* dacă marcarea eșuează, ghidul reapare la următoarea intrare */
  }

  ui.success(`Succes, ${firstName.value}! Ai tot ce îți trebuie ca să începi.`)
  router.push(LANDING_ROUTES[settings.preferences.landing])
}

async function skip() {
  busy.value = true
  await finish()
}
</script>

<template>
  <div class="welcome">
    <div class="welcome__glow" aria-hidden="true" />

    <header class="welcome__top">
      <span class="brand">
        <span class="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path
              d="M3 8.5l3.2 3.2L13 5"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>
        TaskFlow
      </span>

      <button type="button" class="btn btn--ghost" :disabled="busy" @click="skip">
        Sari peste ghid
      </button>
    </header>

    <ol class="steps" :aria-label="`Pasul ${step + 1} din ${STEPS.length}`">
      <li
        v-for="(item, index) in STEPS"
        :key="item.id"
        class="steps__item"
        :class="{ 'steps__item--done': index < step, 'steps__item--active': index === step }"
      >
        <span class="steps__dot" />
        <span class="steps__label">{{ item.title }}</span>
      </li>
    </ol>

    <main class="panel">
      <Transition name="slide" mode="out-in">
        <!-- 1. Intro -->
        <section v-if="current.id === 'intro'" key="intro" class="pane">
          <p class="eyebrow">Bine ai venit</p>
          <h1 class="pane__title">Salut, {{ firstName }}.</h1>
          <p class="pane__text">
            Îți pregătim spațiul de lucru în câteva secunde: profilul, aspectul, ritmul de
            concentrare și primul proiect. Poți schimba orice mai târziu din setări.
          </p>

          <ul class="cards">
            <li class="card-item">
              <span class="card-item__icon">📋</span>
              <p class="card-item__title">Proiecte partajate</p>
              <p class="card-item__text">Sarcini cu prioritate, termen și responsabil.</p>
            </li>
            <li class="card-item">
              <span class="card-item__icon">⏱️</span>
              <p class="card-item__title">Ceas de lucru</p>
              <p class="card-item__text">Sesiuni de concentrare cronometrate, cu istoric.</p>
            </li>
            <li class="card-item">
              <span class="card-item__icon">📈</span>
              <p class="card-item__title">Statistici</p>
              <p class="card-item__text">Vezi cât ai făcut și cât ai lucrat, zi de zi.</p>
            </li>
          </ul>
        </section>

        <!-- 2. Profil -->
        <section v-else-if="current.id === 'profil'" key="profil" class="pane">
          <p class="eyebrow">Pasul 2</p>
          <h1 class="pane__title">Cum te văd colegii</h1>
          <p class="pane__text">Doar numele este obligatoriu, restul ajută echipa să te recunoască.</p>

          <div class="profile">
            <AppAvatar :name="auth.user?.name ?? ''" :hue="profile.avatarHue" :size="72" />

            <div class="profile__fields">
              <div class="field">
                <label class="field__label" for="role">Funcție</label>
                <input
                  id="role"
                  v-model="profile.roleTitle"
                  class="input"
                  maxlength="60"
                  placeholder="Designer, student, freelancer…"
                />
              </div>

              <div class="field">
                <label class="field__label" for="bio">O propoziție despre tine</label>
                <input
                  id="bio"
                  v-model="profile.bio"
                  class="input"
                  maxlength="280"
                  placeholder="Lucrez mai bine dimineața."
                />
              </div>
            </div>
          </div>

          <div class="hues">
            <button
              v-for="hue in hues"
              :key="hue"
              type="button"
              class="hues__item"
              :class="{ 'hues__item--active': profile.avatarHue === hue }"
              :style="{ background: `hsl(${hue} 62% 52%)` }"
              :title="`Nuanța ${hue}`"
              @click="profile.avatarHue = hue"
            />
          </div>
        </section>

        <!-- 3. Aspect -->
        <section v-else-if="current.id === 'aspect'" key="aspect" class="pane">
          <p class="eyebrow">Pasul 3</p>
          <h1 class="pane__title">Alege cum arată</h1>
          <p class="pane__text">Se aplică imediat, ca să vezi rezultatul înainte să mergi mai departe.</p>

          <div class="choices">
            <button
              v-for="option in THEME_OPTIONS"
              :key="option.value"
              type="button"
              class="choice"
              :class="{ 'choice--active': settings.preferences.theme === option.value }"
              @click="settings.update({ theme: option.value })"
            >
              <span class="choice__preview" :class="`choice__preview--${option.value}`" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span class="choice__label">{{ option.label }}</span>
              <span class="choice__hint">{{ option.hint }}</span>
            </button>
          </div>

          <p class="eyebrow accents__title">Accent</p>
          <div class="accents">
            <button
              v-for="option in ACCENT_OPTIONS"
              :key="option.value"
              type="button"
              class="accents__item"
              :class="{ 'accents__item--active': settings.preferences.accent === option.value }"
              :style="{ background: option.color }"
              :title="option.label"
              @click="settings.update({ accent: option.value })"
            >
              <span class="sr-only">{{ option.label }}</span>
            </button>
          </div>
        </section>

        <!-- 4. Ritm -->
        <section v-else-if="current.id === 'ritm'" key="ritm" class="pane">
          <p class="eyebrow">Pasul 4</p>
          <h1 class="pane__title">Cum vrei să lucrezi</h1>
          <p class="pane__text">
            Ceasul din aplicație alternează concentrarea cu pauzele. Alege intervalul care ți se
            potrivește.
          </p>

          <div class="choices">
            <button
              v-for="rhythm in RHYTHMS"
              :key="rhythm.id"
              type="button"
              class="choice"
              :class="{ 'choice--active': rhythmId === rhythm.id }"
              @click="applyRhythm(rhythm)"
            >
              <span class="choice__big numeric">{{ rhythm.focus }}</span>
              <span class="choice__label">{{ rhythm.label }}</span>
              <span class="choice__hint">{{ rhythm.hint }}</span>
            </button>
          </div>

          <div class="goal">
            <label class="field__label" for="goal">
              Obiectiv zilnic: {{ settings.preferences.dailyGoal }} sarcini
            </label>
            <input
              id="goal"
              class="goal__slider"
              type="range"
              min="1"
              max="15"
              :value="settings.preferences.dailyGoal"
              @change="settings.update({ dailyGoal: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
        </section>

        <!-- 5. Primul proiect -->
        <section v-else-if="current.id === 'proiect'" key="proiect" class="pane">
          <p class="eyebrow">Pasul 5</p>
          <h1 class="pane__title">Primul tău proiect</h1>

          <template v-if="hasProjects">
            <p class="pane__text">
              Ai deja {{ projects.items.length }}
              {{ projects.items.length === 1 ? 'proiect' : 'proiecte' }}. Poți trece mai departe.
            </p>
            <ul class="existing">
              <li v-for="item in projects.items.slice(0, 5)" :key="item.id">
                <span class="dot" :style="{ background: `var(--color-${item.color})` }" />
                {{ item.name }}
              </li>
            </ul>
          </template>

          <template v-else>
            <p class="pane__text">
              Alege un punct de plecare. Îl umplem cu câteva sarcini pe care le poți schimba oricând.
            </p>

            <div class="choices">
              <button
                v-for="template in templateList"
                :key="template.id"
                type="button"
                class="choice"
                :class="{ 'choice--active': project.template === template.id }"
                @click="selectTemplate(template.id)"
              >
                <span class="choice__label">{{ template.label }}</span>
                <span class="choice__hint">{{ template.tasks.length }} sarcini de pornire</span>
              </button>
            </div>

            <div class="field">
              <label class="field__label" for="project">Numele proiectului</label>
              <input id="project" v-model="project.name" class="input" maxlength="80" />
            </div>

            <div class="colors">
              <button
                v-for="color in colors"
                :key="color"
                type="button"
                class="colors__item"
                :class="{ 'colors__item--active': project.color === color }"
                :style="{ background: `var(--color-${color})` }"
                :title="color"
                @click="project.color = color"
              />
            </div>
          </template>
        </section>

        <!-- 6. Gata -->
        <section v-else key="gata" class="pane pane--center">
          <span class="done" aria-hidden="true">✓</span>
          <h1 class="pane__title">Totul e pregătit</h1>
          <p class="pane__text">
            Panoul îți arată ce ai de făcut azi, ceasul te ține concentrat, iar statisticile îți
            spun cum a mers săptămâna.
          </p>

          <ul class="summary">
            <li><strong>Profil</strong> {{ profile.roleTitle || 'completat mai târziu' }}</li>
            <li>
              <strong>Ritm</strong> {{ settings.preferences.focusMinutes }} /
              {{ settings.preferences.shortBreakMinutes }} minute
            </li>
            <li><strong>Obiectiv</strong> {{ settings.preferences.dailyGoal }} sarcini pe zi</li>
            <li><strong>Proiecte</strong> {{ projects.items.length }} disponibile</li>
          </ul>
        </section>
      </Transition>

      <footer class="panel__footer">
        <button
          v-if="step > 0"
          type="button"
          class="btn btn--ghost"
          :disabled="busy"
          @click="back"
        >
          Înapoi
        </button>

        <span class="panel__progress numeric">{{ step + 1 }} / {{ STEPS.length }}</span>

        <button type="button" class="btn btn--primary" :disabled="busy" @click="next">
          {{ isLast ? 'Intră în aplicație' : busy ? 'Se salvează…' : 'Continuă' }}
        </button>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.welcome {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(var(--step) * 3);
  padding: calc(var(--step) * 3);
  overflow: hidden;
}

/* Un halou discret în spate, ca pagina să nu fie doar un formular pe alb. */
.welcome__glow {
  position: absolute;
  top: -240px;
  left: 50%;
  width: 900px;
  height: 640px;
  transform: translateX(-50%);
  background: radial-gradient(closest-side, var(--surface-soft), transparent 72%);
  pointer-events: none;
}

.welcome__top {
  position: relative;
  width: 100%;
  max-width: 720px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.brand {
  display: flex;
  align-items: center;
  gap: var(--step);
  font-weight: 600;
  letter-spacing: -0.01em;
}

.brand__mark {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-contrast);
}

.brand__mark svg {
  width: 15px;
  height: 15px;
}

.steps {
  position: relative;
  list-style: none;
  display: flex;
  align-items: center;
  gap: calc(var(--step) * 2);
  flex-wrap: wrap;
  justify-content: center;
}

.steps__item {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-faint);
  font-size: 12px;
}

.steps__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--border-strong);
  transition: all 0.22s var(--ease);
}

.steps__item--done .steps__dot {
  background: var(--accent);
  opacity: 0.5;
}

.steps__item--active {
  color: var(--text);
  font-weight: 500;
}

.steps__item--active .steps__dot {
  background: var(--accent);
  transform: scale(1.4);
}

.panel {
  position: relative;
  width: 100%;
  max-width: 720px;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lifted);
}

.pane {
  padding: calc(var(--step) * 4);
  min-height: 340px;
}

.pane--center {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.pane__title {
  margin-top: 4px;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.pane__text {
  max-width: 52ch;
  margin-top: var(--step);
  color: var(--text-soft);
  font-size: 14px;
}

.cards {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--step);
  margin-top: calc(var(--step) * 3);
}

.card-item {
  padding: calc(var(--step) * 2);
  background: var(--surface-soft);
  border-radius: var(--radius);
}

.card-item__icon {
  font-size: 20px;
}

.card-item__title {
  margin-top: 6px;
  font-size: 14px;
  font-weight: 500;
}

.card-item__text {
  margin-top: 2px;
  color: var(--text-faint);
  font-size: 12px;
}

.profile {
  display: flex;
  align-items: center;
  gap: calc(var(--step) * 2);
  margin-top: calc(var(--step) * 3);
}

.profile__fields {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--step);
}

.hues,
.colors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: calc(var(--step) * 2);
}

.hues__item,
.colors__item {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  opacity: 0.5;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.hues__item:hover,
.colors__item:hover {
  opacity: 0.85;
}

.hues__item--active,
.colors__item--active {
  opacity: 1;
  transform: scale(1.15);
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--border-strong);
}

.choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--step);
  margin: calc(var(--step) * 3) 0 calc(var(--step) * 2);
}

.choice {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: calc(var(--step) * 1.5);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  text-align: left;
  transition: border-color 0.18s var(--ease), transform 0.18s var(--ease);
}

.choice:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.choice--active {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}

.choice__label {
  font-size: 14px;
  font-weight: 500;
}

.choice__hint {
  color: var(--text-faint);
  font-size: 12px;
}

.choice__big {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.choice__preview {
  display: flex;
  gap: 3px;
  height: 34px;
  margin-bottom: var(--step);
  padding: 5px;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.choice__preview span {
  flex: 1;
  border-radius: 3px;
}

.choice__preview--light {
  background: #fbfbfa;
}

.choice__preview--light span {
  background: #e7e5e4;
}

.choice__preview--dark {
  background: #131211;
}

.choice__preview--dark span {
  background: #3d3a37;
}

.choice__preview--system {
  background: linear-gradient(105deg, #fbfbfa 50%, #131211 50%);
}

.choice__preview--system span {
  background: rgba(128, 128, 128, 0.45);
}

.accents__title {
  margin-top: var(--step);
}

.accents {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.accents__item {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  opacity: 0.5;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.accents__item--active {
  opacity: 1;
  transform: scale(1.15);
  box-shadow: 0 0 0 2px var(--surface), 0 0 0 3px var(--border-strong);
}

.goal {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.goal__slider {
  width: 100%;
  max-width: 320px;
  accent-color: var(--accent);
}

.existing {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: calc(var(--step) * 2);
  color: var(--text-soft);
  font-size: 14px;
}

.existing li {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.done {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  margin-bottom: var(--step);
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 24px;
  animation: pop 0.4s var(--ease);
}

@keyframes pop {
  from {
    transform: scale(0.6);
    opacity: 0;
  }
}

.summary {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: var(--step);
  width: 100%;
  margin-top: calc(var(--step) * 3);
  text-align: left;
}

.summary li {
  display: flex;
  flex-direction: column;
  padding: var(--step);
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 13px;
}

.summary strong {
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.panel__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--step);
  padding: var(--step) calc(var(--step) * 4) calc(var(--step) * 2.5);
  border-top: 1px solid var(--border);
}

.panel__progress {
  margin-right: auto;
  color: var(--text-faint);
  font-size: 12px;
}

/* Trecerea dintre pași: un pas mic spre stânga, nimic spectaculos. */
.slide-enter-active,
.slide-leave-active {
  transition: opacity 0.22s var(--ease), transform 0.22s var(--ease);
}

.slide-enter-from {
  opacity: 0;
  transform: translateX(14px);
}

.slide-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}

@media (max-width: 700px) {
  .steps__label {
    display: none;
  }

  .pane {
    padding: calc(var(--step) * 2.5);
  }

  .panel__footer {
    padding: var(--step) calc(var(--step) * 2.5) calc(var(--step) * 2);
  }
}
</style>
