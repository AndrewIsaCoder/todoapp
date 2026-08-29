<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAvatar from '@/components/AppAvatar.vue'
import { ApiError } from '@/lib/api'
import { describeActivity, formatRelativeTime, ROLE_LABELS } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'
import type { ProjectColor, Role } from '@/types'

const emit = defineEmits<{ close: [] }>()

const projects = useProjectsStore()
const auth = useAuthStore()
const ui = useUiStore()
const router = useRouter()

const tab = ref<'members' | 'activity' | 'settings'>('members')
const inviteEmail = ref('')
const inviteRole = ref<Role>('editor')
const inviteError = ref('')
const busy = ref(false)
const confirmingDelete = ref(false)

const colors: ProjectColor[] = ['slate', 'rose', 'amber', 'emerald', 'sky', 'violet']

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  const target = event.target
  if (target instanceof HTMLElement && target.matches('input, textarea, select')) {
    target.blur()
    return
  }
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  if (projects.current) projects.fetchActivity(projects.current.id).catch(() => {})
})

onUnmounted(() => window.removeEventListener('keydown', onKeydown))

async function invite() {
  const email = inviteEmail.value.trim()
  const project = projects.current
  if (!email || !project) return

  inviteError.value = ''
  busy.value = true

  try {
    await projects.addMember(project.id, email, inviteRole.value)
    inviteEmail.value = ''
    ui.success('Membrul a fost adăugat în proiect')
  } catch (error) {
    inviteError.value =
      error instanceof ApiError ? error.message : 'Membrul nu a putut fi adăugat'
  } finally {
    busy.value = false
  }
}

async function changeRole(memberId: string, role: Role) {
  const project = projects.current
  if (!project) return

  try {
    await projects.changeMemberRole(project.id, memberId, role)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Rolul nu a putut fi schimbat')
  }
}

async function removeMember(memberId: string, name: string) {
  const project = projects.current
  if (!project) return

  try {
    await projects.removeMember(project.id, memberId)
    ui.notify(`${name} a fost scos din proiect`)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Membrul nu a putut fi eliminat')
  }
}

async function updateProject(changes: { name?: string; color?: ProjectColor; archived?: boolean }) {
  const project = projects.current
  if (!project) return

  try {
    await projects.update(project.id, changes)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Modificarea nu a fost salvată')
  }
}

async function deleteProject() {
  const project = projects.current
  if (!project) return

  try {
    await projects.remove(project.id)
    emit('close')
    router.push('/proiecte')
    ui.notify(`Proiectul „${project.name}” a fost șters`)
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : 'Proiectul nu a putut fi șters')
  }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <aside v-if="projects.current" class="panel" role="dialog" aria-label="Setările proiectului">
      <header class="panel__head">
        <h2 class="panel__title">{{ projects.current.name }}</h2>
        <button type="button" class="panel__close" title="Închide (Esc)" @click="emit('close')">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </button>
      </header>

      <div class="tabs" role="tablist">
        <button
          type="button"
          class="tab"
          :class="{ 'tab--active': tab === 'members' }"
          @click="tab = 'members'"
        >
          Membri
        </button>
        <button
          type="button"
          class="tab"
          :class="{ 'tab--active': tab === 'activity' }"
          @click="tab = 'activity'"
        >
          Activitate
        </button>
        <button
          v-if="projects.isOwner"
          type="button"
          class="tab"
          :class="{ 'tab--active': tab === 'settings' }"
          @click="tab = 'settings'"
        >
          Setări
        </button>
      </div>

      <!-- Membri -->
      <section v-if="tab === 'members'" class="section">
        <ul class="members">
          <li v-for="member in projects.members" :key="member.id" class="member">
            <AppAvatar :name="member.name" :hue="member.avatarHue" :size="30" />

            <div class="member__body">
              <p class="member__name">
                {{ member.name }}
                <span v-if="member.id === auth.user?.id" class="member__you">tu</span>
              </p>
              <p class="member__email">{{ member.email }}</p>
            </div>

            <select
              v-if="projects.isOwner && member.id !== projects.current.ownerId"
              class="member__role"
              :value="member.role"
              @change="changeRole(member.id, ($event.target as HTMLSelectElement).value as Role)"
            >
              <option value="editor">Editor</option>
              <option value="viewer">Vizualizare</option>
            </select>
            <span v-else class="pill">{{ ROLE_LABELS[member.role] }}</span>

            <button
              v-if="projects.isOwner && member.id !== projects.current.ownerId"
              type="button"
              class="member__remove"
              title="Scoate din proiect"
              @click="removeMember(member.id, member.name)"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
            </button>
          </li>
        </ul>

        <form v-if="projects.isOwner" class="invite" @submit.prevent="invite">
          <p class="section__title">Adaugă un membru</p>
          <div class="invite__row">
            <input
              v-model="inviteEmail"
              type="email"
              class="input"
              placeholder="email@exemplu.ro"
              aria-label="Emailul membrului"
              @keydown.enter.prevent="invite"
            />
            <select v-model="inviteRole" class="invite__role" aria-label="Rolul membrului">
              <option value="editor">Editor</option>
              <option value="viewer">Vizualizare</option>
            </select>
            <button type="submit" class="btn btn--primary" :disabled="busy || !inviteEmail.trim()">
              Adaugă
            </button>
          </div>
          <p v-if="inviteError" class="form-error">{{ inviteError }}</p>
          <p v-else class="hint">Persoana trebuie să aibă deja cont în TaskFlow.</p>
        </form>
      </section>

      <!-- Activitate -->
      <section v-else-if="tab === 'activity'" class="section">
        <ol v-if="projects.activity.length" class="feed">
          <li v-for="entry in projects.activity" :key="entry.id" class="event">
            <AppAvatar :name="entry.actor.name" :hue="entry.actor.avatarHue" :size="22" />
            <p class="event__text">
              <strong>{{ entry.actor.name }}</strong>
              {{ describeActivity(entry.type, entry.payload) }}
              <span class="event__time">{{ formatRelativeTime(entry.createdAt) }}</span>
            </p>
          </li>
        </ol>
        <p v-else class="hint">Nu există activitate înregistrată.</p>
      </section>

      <!-- Setări -->
      <section v-else class="section">
        <div class="field">
          <label class="field__label" for="project-name">Nume</label>
          <input
            id="project-name"
            class="input"
            :value="projects.current.name"
            maxlength="80"
            @change="updateProject({ name: ($event.target as HTMLInputElement).value.trim() || projects.current!.name })"
          />
        </div>

        <div class="field">
          <span class="field__label">Culoare</span>
          <div class="colors">
            <button
              v-for="color in colors"
              :key="color"
              type="button"
              class="color"
              :class="{ 'color--active': projects.current.color === color }"
              :style="{ background: `var(--color-${color})` }"
              :title="color"
              @click="updateProject({ color })"
            />
          </div>
        </div>

        <div class="danger">
          <div class="danger__row">
            <div>
              <p class="danger__title">
                {{ projects.current.archived ? 'Scoate din arhivă' : 'Arhivează proiectul' }}
              </p>
              <p class="hint">Proiectul arhivat rămâne vizibil, dar iese din lista principală.</p>
            </div>
            <button
              type="button"
              class="btn btn--outline"
              @click="updateProject({ archived: !projects.current.archived })"
            >
              {{ projects.current.archived ? 'Restaurează' : 'Arhivează' }}
            </button>
          </div>

          <div class="danger__row">
            <div>
              <p class="danger__title">Șterge proiectul</p>
              <p class="hint">Se șterg toate sarcinile, comentariile și jurnalul. Ireversibil.</p>
            </div>
            <button
              v-if="!confirmingDelete"
              type="button"
              class="btn btn--danger"
              @click="confirmingDelete = true"
            >
              Șterge
            </button>
            <span v-else class="confirm">
              <button type="button" class="btn btn--danger" @click="deleteProject">Confirm</button>
              <button type="button" class="btn btn--ghost" @click="confirmingDelete = false">
                Renunț
              </button>
            </span>
          </div>
        </div>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(0, 0, 0, 0.28);
  display: flex;
  justify-content: flex-end;
}

.panel {
  width: min(440px, 100%);
  height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
  padding: calc(var(--step) * 3);
  background: var(--bg);
  border-left: 1px solid var(--border);
  box-shadow: var(--shadow-lifted);
  animation: slide-in 0.22s var(--ease);
}

@keyframes slide-in {
  from {
    transform: translateX(16px);
    opacity: 0;
  }
}

.panel__head {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.panel__title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.panel__close {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
}

.panel__close svg {
  width: 14px;
  height: 14px;
}

.panel__close:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.tabs {
  display: flex;
  gap: 2px;
  padding-bottom: var(--step);
  border-bottom: 1px solid var(--border);
}

.tab {
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
  font-size: 13px;
  transition: all 0.18s var(--ease);
}

.tab:hover {
  color: var(--text);
}

.tab--active {
  background: var(--surface-soft);
  color: var(--text);
  font-weight: 500;
}

.section {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
}

.section__title {
  color: var(--text-faint);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.members {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--step);
}

.member {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.member__body {
  flex: 1;
  min-width: 0;
}

.member__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}

.member__you {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--surface-soft);
  color: var(--text-faint);
  font-size: 10px;
  font-weight: 400;
}

.member__email {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-faint);
  font-size: 12px;
}

.member__role {
  padding: 3px 6px;
  background: none;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 12px;
  cursor: pointer;
}

.member__role:hover {
  border-color: var(--border);
}

.member__remove {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-sm);
  color: var(--text-faint);
}

.member__remove svg {
  width: 12px;
  height: 12px;
}

.member__remove:hover {
  background: var(--high-soft);
  color: var(--danger);
}

.invite {
  display: flex;
  flex-direction: column;
  gap: var(--step);
  padding-top: calc(var(--step) * 2);
  border-top: 1px solid var(--border);
}

.invite__row {
  display: flex;
  gap: 6px;
}

.invite__row .input {
  flex: 1;
  min-width: 0;
}

.invite__role {
  padding: 0 6px;
  background: var(--surface-soft);
  border: none;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 12px;
  cursor: pointer;
}

.hint {
  color: var(--text-faint);
  font-size: 12px;
}

.feed {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
}

.event {
  display: flex;
  gap: var(--step);
}

.event__text {
  font-size: 13px;
  line-height: 1.5;
}

.event__text strong {
  font-weight: 500;
}

.event__time {
  margin-left: 4px;
  color: var(--text-faint);
  font-size: 11px;
  white-space: nowrap;
}

.colors {
  display: flex;
  gap: var(--step);
}

.color {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  opacity: 0.45;
  transition: opacity 0.18s var(--ease), transform 0.18s var(--ease);
}

.color:hover {
  opacity: 0.8;
}

.color--active {
  opacity: 1;
  transform: scale(1.12);
  box-shadow: 0 0 0 2px var(--bg), 0 0 0 3px currentColor;
}

.danger {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
  margin-top: var(--step);
  padding-top: calc(var(--step) * 2);
  border-top: 1px solid var(--border);
}

.danger__row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--step);
}

.danger__title {
  font-size: 13px;
  font-weight: 500;
}

.confirm {
  display: flex;
  gap: 4px;
}
</style>
