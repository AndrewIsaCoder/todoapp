<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AppAvatar from '@/components/AppAvatar.vue'
import BarChart from '@/components/BarChart.vue'
import { ApiError } from '@/lib/api'
import {
  actionLabel,
  describeActivity,
  formatDuration,
  formatRelativeTime,
  pageLabel,
  ROLE_LABELS
} from '@/lib/format'
import { useAdminStore } from '@/stores/admin'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'

/** Fișa unui cont din panoul de administrare: activitate, proiecte, dispozitive, acțiuni. */
const emit = defineEmits<{ close: [] }>()

const admin = useAdminStore()
const auth = useAuthStore()
const ui = useUiStore()

const busy = ref(false)
const confirmRevoke = ref(false)

const detail = computed(() => admin.detail)
const user = computed(() => detail.value?.user)
const isSelf = computed(() => user.value?.id === auth.user?.id)

const chart = computed(() =>
  (detail.value?.series ?? []).map((day, index, list) => ({
    label: index % 5 === 0 || index === list.length - 1 ? day.date.slice(8) : '',
    caption: day.date,
    value: day.actions,
    highlight: index === list.length - 1
  }))
)

const maxAction = computed(() => Math.max(1, ...(detail.value?.actions ?? []).map((entry) => entry.count)))
const maxPage = computed(() => Math.max(1, ...(detail.value?.pages ?? []).map((entry) => entry.minutes || entry.visits)))

async function toggleAdmin() {
  if (!user.value) return
  busy.value = true
  try {
    await admin.setAdmin(user.value.id, !user.value.isAdmin)
    ui.success(user.value.isAdmin ? `${user.value.name} este acum administrator` : 'Drepturile de administrator au fost retrase')
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Modificarea nu a putut fi salvată')
  } finally {
    busy.value = false
  }
}

async function revoke() {
  if (!user.value) return
  busy.value = true
  try {
    const count = await admin.revokeSessions(user.value.id)
    ui.success(count ? `${count} ${count === 1 ? 'sesiune închisă' : 'sesiuni închise'}` : 'Nu era nicio sesiune deschisă')
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Sesiunile nu au putut fi închise')
  } finally {
    busy.value = false
    confirmRevoke.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <aside class="panel" role="dialog" aria-label="Detaliile contului">
      <button type="button" class="panel__close" title="Închide (Esc)" @click="emit('close')">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>

      <p v-if="admin.loadingDetail && !detail" class="muted">Se încarcă…</p>

      <template v-else-if="detail && user">
        <header class="head">
          <div class="head__avatar">
            <AppAvatar :name="user.name" :hue="user.avatarHue" :size="52" />
            <span v-if="user.online" class="head__dot" :title="user.live ? 'Conectat acum' : 'Activ recent'" />
          </div>

          <div class="head__text">
            <h2 class="head__name">
              {{ user.name }}
              <span v-if="user.isAdmin" class="pill pill--admin">admin</span>
            </h2>
            <p class="head__meta">{{ user.email }}</p>
            <p class="head__meta">
              {{ user.roleTitle || 'Fără funcție' }} · cont creat {{ formatRelativeTime(user.createdAt) }}
            </p>
          </div>
        </header>

        <p v-if="user.bio" class="bio">„{{ user.bio }}”</p>

        <div class="presence">
          <span class="presence__state" :class="{ 'presence__state--on': user.online }">
            {{ user.online ? (user.live ? 'Conectat acum' : 'Online') : 'Offline' }}
          </span>
          <span class="muted">
            <template v-if="user.lastSeenAt">
              văzut {{ formatRelativeTime(user.lastSeenAt) }} · pe {{ pageLabel(user.lastPage) }}
            </template>
            <template v-else>nu a fost văzut încă</template>
          </span>
        </div>

        <ul class="numbers">
          <li><strong class="numeric">{{ user.stats.projects }}</strong><span>proiecte</span></li>
          <li><strong class="numeric">{{ user.stats.tasksCreated }}</strong><span>sarcini create</span></li>
          <li><strong class="numeric">{{ user.stats.tasksCompleted }}</strong><span>finalizate</span></li>
          <li><strong class="numeric">{{ user.stats.comments }}</strong><span>comentarii</span></li>
          <li><strong class="numeric">{{ formatDuration(user.stats.focusSeconds) }}</strong><span>concentrare</span></li>
          <li><strong class="numeric">{{ formatDuration(user.stats.minutes * 60) }}</strong><span>în aplicație</span></li>
        </ul>

        <section class="block">
          <h3 class="block__title">Acțiuni în ultimele 30 de zile</h3>
          <BarChart :data="chart" unit="acțiuni" :height="80" />
          <p class="muted chart-note">
            {{ formatDuration(detail.series.reduce((sum, day) => sum + day.minutes, 0) * 60) }} în aplicație ·
            {{ formatDuration(detail.series.reduce((sum, day) => sum + day.focusSeconds, 0)) }} de concentrare
          </p>
        </section>

        <div class="split">
          <section class="block">
            <h3 class="block__title">Ce face cel mai des</h3>
            <div v-for="entry in detail.actions.slice(0, 7)" :key="entry.type" class="meter">
              <span class="meter__label">{{ actionLabel(entry.type) }}</span>
              <span class="meter__bar"><span :style="{ width: `${(entry.count / maxAction) * 100}%` }" /></span>
              <span class="meter__value numeric">{{ entry.count }}</span>
            </div>
            <p v-if="!detail.actions.length" class="muted">Nicio acțiune încă.</p>
          </section>

          <section class="block">
            <h3 class="block__title">Unde stă</h3>
            <div v-for="entry in detail.pages.slice(0, 7)" :key="entry.page" class="meter">
              <span class="meter__label">{{ pageLabel(entry.page) }}</span>
              <span class="meter__bar meter__bar--soft">
                <span :style="{ width: `${((entry.minutes || entry.visits) / maxPage) * 100}%` }" />
              </span>
              <span class="meter__value numeric">{{ formatDuration(entry.minutes * 60) }}</span>
            </div>
            <p v-if="!detail.pages.length" class="muted">Nicio vizită înregistrată.</p>
          </section>
        </div>

        <section class="block">
          <h3 class="block__title">Proiecte ({{ detail.projects.length }})</h3>
          <ul class="list">
            <li v-for="project in detail.projects" :key="project.id" class="list__item">
              <span class="dot" :style="{ background: `var(--color-${project.color})` }" />
              <span class="list__main">{{ project.name }}</span>
              <span class="pill">{{ ROLE_LABELS[project.role] }}</span>
              <span class="muted numeric">{{ project.open }}/{{ project.total }} · {{ project.members }} membri</span>
            </li>
            <li v-if="!detail.projects.length" class="muted">Niciun proiect.</li>
          </ul>
        </section>

        <section class="block">
          <h3 class="block__title">Acțiuni recente</h3>
          <ul class="list">
            <li v-for="entry in detail.activity.slice(0, 12)" :key="entry.id" class="list__item list__item--stack">
              <span>
                {{ describeActivity(entry.type, entry.payload) }}
                <span v-if="entry.project" class="muted">în {{ entry.project.name }}</span>
              </span>
              <span class="muted">{{ formatRelativeTime(entry.createdAt) }}</span>
            </li>
            <li v-if="!detail.activity.length" class="muted">Nimic de afișat.</li>
          </ul>
        </section>

        <section class="block">
          <h3 class="block__title">Dispozitive conectate ({{ detail.sessions.length }})</h3>
          <ul class="list">
            <li v-for="session in detail.sessions" :key="session.id" class="list__item">
              <span class="list__main">{{ session.device }}</span>
              <span class="muted">din {{ formatRelativeTime(session.createdAt) }}</span>
            </li>
            <li v-if="!detail.sessions.length" class="muted">Nicio sesiune deschisă.</li>
          </ul>
        </section>

        <section class="block actions">
          <h3 class="block__title">Administrare</h3>

          <div class="action">
            <div>
              <p class="action__label">Drept de administrator</p>
              <p class="muted">
                <template v-if="user.configuredAdmin">Setat prin variabila ADMIN_EMAILS.</template>
                <template v-else-if="isSelf">Nu îți poți retrage singur drepturile.</template>
                <template v-else>Acces complet la acest panou.</template>
              </p>
            </div>
            <button
              type="button"
              class="btn btn--outline"
              :disabled="busy || user.configuredAdmin || (isSelf && user.isAdmin)"
              @click="toggleAdmin"
            >
              {{ user.isAdmin ? 'Retrage drepturile' : 'Fă-l administrator' }}
            </button>
          </div>

          <div class="action">
            <div>
              <p class="action__label">Deconectează de pe toate dispozitivele</p>
              <p class="muted">Contul rămâne, dar trebuie să se autentifice din nou.</p>
            </div>
            <template v-if="!confirmRevoke">
              <button
                type="button"
                class="btn btn--danger"
                :disabled="busy || isSelf || !detail.sessions.length"
                @click="confirmRevoke = true"
              >
                Deconectează
              </button>
            </template>
            <div v-else class="confirm">
              <button type="button" class="btn btn--danger" :disabled="busy" @click="revoke">Confirmă</button>
              <button type="button" class="btn btn--ghost" @click="confirmRevoke = false">Renunță</button>
            </div>
          </div>
        </section>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: flex-end;
  background: rgba(0, 0, 0, 0.25);
  animation: fade 0.18s var(--ease);
}

.panel {
  position: relative;
  width: min(560px, 100%);
  height: 100%;
  overflow-y: auto;
  padding: calc(var(--step) * 3);
  background: var(--surface);
  border-left: 1px solid var(--border);
  box-shadow: var(--shadow-lifted);
  animation: slide 0.22s var(--ease);
}

@keyframes fade {
  from {
    opacity: 0;
  }
}

@keyframes slide {
  from {
    transform: translateX(24px);
    opacity: 0;
  }
}

.panel__close {
  position: absolute;
  top: calc(var(--step) * 2);
  right: calc(var(--step) * 2);
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--text-faint);
}

.panel__close:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.panel__close svg {
  width: 14px;
  height: 14px;
}

.head {
  display: flex;
  align-items: center;
  gap: calc(var(--step) * 2);
  padding-right: calc(var(--step) * 4);
}

.head__avatar {
  position: relative;
}

.head__dot {
  position: absolute;
  right: 1px;
  bottom: 1px;
  width: 12px;
  height: 12px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--ok);
}

.head__text {
  min-width: 0;
}

.head__name {
  display: flex;
  align-items: center;
  gap: var(--step);
  font-size: 18px;
  font-weight: 600;
}

.head__meta {
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-soft);
  font-size: 13px;
}

.pill--admin {
  background: var(--accent);
  color: var(--accent-contrast);
}

.bio {
  margin-top: calc(var(--step) * 2);
  color: var(--text-soft);
  font-size: 13px;
  font-style: italic;
}

.presence {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--step);
  margin-top: calc(var(--step) * 2);
  font-size: 12px;
}

.presence__state {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface-soft);
  color: var(--text-soft);
  font-weight: 500;
}

.presence__state--on {
  background: var(--low-soft);
  color: var(--ok);
}

.numbers {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--step);
  margin-top: calc(var(--step) * 2);
}

.numbers li {
  display: flex;
  flex-direction: column;
  padding: var(--step) calc(var(--step) * 1.25);
  background: var(--surface-soft);
  border-radius: var(--radius-sm);
}

.numbers strong {
  font-size: 17px;
  font-weight: 600;
}

.numbers span {
  color: var(--text-faint);
  font-size: 11px;
}

.block {
  margin-top: calc(var(--step) * 3);
}

.block__title {
  margin-bottom: var(--step);
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.chart-note {
  margin-top: 6px;
  font-size: 12px;
}

.split {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(var(--step) * 2);
}

.meter {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 0;
  font-size: 12px;
}

.meter__label {
  width: 44%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-soft);
}

.meter__bar {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: var(--surface-soft);
  overflow: hidden;
}

.meter__bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
}

.meter__bar--soft span {
  background: var(--color-sky);
}

.meter__value {
  min-width: 34px;
  color: var(--text-faint);
  text-align: right;
}

.list {
  list-style: none;
  display: flex;
  flex-direction: column;
  font-size: 13px;
}

.list__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 0;
  border-top: 1px solid var(--border);
}

.list__item--stack {
  justify-content: space-between;
}

.list__item .muted {
  font-size: 12px;
  white-space: nowrap;
}

.list__main {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.action {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--step) * 2);
  padding: var(--step) 0;
  border-top: 1px solid var(--border);
  font-size: 12px;
}

.action__label {
  font-size: 13px;
  font-weight: 500;
}

.confirm {
  display: flex;
  gap: 4px;
}

@media (max-width: 600px) {
  .split {
    grid-template-columns: 1fr;
  }

  .numbers {
    grid-template-columns: repeat(2, 1fr);
  }

  .action {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
