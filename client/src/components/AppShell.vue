<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAvatar from '@/components/AppAvatar.vue'
import ProjectSidebar from '@/components/ProjectSidebar.vue'
import TimerBadge from '@/components/TimerBadge.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'

const auth = useAuthStore()
const projects = useProjectsStore()
const settings = useSettingsStore()
const ui = useUiStore()
const router = useRouter()

const menuOpen = ref(false)

/** Secțiunile personale, deasupra listei de proiecte. */
const links = [
  { to: '/panou', label: 'Panou', icon: 'M2.5 8.5L8 3l5.5 5.5M4 7.5V13h8V7.5' },
  { to: '/azi', label: 'Azi', icon: 'M3 4.5h10v8H3zM3 7h10M5.5 2.5v3M10.5 2.5v3' },
  { to: '/calendar', label: 'Calendar', icon: 'M2.5 5.5h11v8h-11zM2.5 8.5h11M5 3v2M11 3v2' },
  { to: '/focus', label: 'Focus', icon: 'M8 3.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zM8 5.8V8l1.6 1.2' },
  { to: '/statistici', label: 'Statistici', icon: 'M3 13V8M8 13V3.5M13 13v-3' }
]

onMounted(() => {
  if (!projects.loaded) projects.fetchAll()
})

async function logout() {
  await auth.logout()
  router.push('/autentificare')
}

function go(path: string) {
  menuOpen.value = false
  router.push(path)
}
</script>

<template>
  <div class="shell" :class="{ 'shell--drawer': ui.sidebarOpen }">
    <div class="shell__backdrop" @click="ui.toggleSidebar(false)" />

    <aside class="shell__sidebar">
      <div class="brand">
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
        <span class="brand__name">TaskFlow</span>

        <button
          type="button"
          class="brand__theme"
          :title="settings.isDark ? 'Treci pe tema deschisă' : 'Treci pe tema închisă'"
          @click="settings.toggleTheme()"
        >
          <svg v-if="settings.isDark" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="3.2" fill="currentColor" />
            <path
              d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
            />
          </svg>
          <svg v-else viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13 9.6A5.6 5.6 0 016.4 3a5.6 5.6 0 106.6 6.6z"
              fill="currentColor"
            />
          </svg>
          <span class="sr-only">Schimbă tema</span>
        </button>
      </div>

      <nav class="main-nav" aria-label="Secțiuni">
        <RouterLink
          v-for="link in links"
          :key="link.to"
          class="main-nav__item"
          active-class="main-nav__item--active"
          :to="link.to"
          @click="ui.toggleSidebar(false)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path :d="link.icon" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          {{ link.label }}
        </RouterLink>

        <RouterLink
          v-if="auth.user?.isAdmin"
          class="main-nav__item"
          active-class="main-nav__item--active"
          to="/admin"
          @click="ui.toggleSidebar(false)"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 2l5 2v3.6c0 3-2.1 5.6-5 6.4-2.9-.8-5-3.4-5-6.4V4z"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
              stroke-linejoin="round"
            />
          </svg>
          Admin
        </RouterLink>
      </nav>

      <ProjectSidebar />

      <div class="account">
        <TimerBadge />

        <button
          type="button"
          class="account__button"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <AppAvatar :name="auth.user?.name ?? ''" :hue="auth.user?.avatarHue ?? 0" :size="26" />
          <span class="account__name">{{ auth.user?.name }}</span>
          <svg class="account__chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M4.5 6.5L8 10l3.5-3.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>

        <Transition name="fade">
          <div v-if="menuOpen" class="account__menu">
            <p class="account__email">{{ auth.user?.email }}</p>
            <button type="button" class="account__item" @click="go('/profil')">Profilul meu</button>
            <button type="button" class="account__item" @click="go('/setari')">Setări</button>
            <button
              type="button"
              class="account__item"
              @click="((menuOpen = false), ui.toggleCommandPalette(true))"
            >
              Comenzi rapide
              <kbd>Ctrl K</kbd>
            </button>
            <button type="button" class="account__item account__item--danger" @click="logout">
              Ieși din cont
            </button>
          </div>
        </Transition>
      </div>
    </aside>

    <main class="shell__main">
      <slot />
    </main>
  </div>
</template>

<style scoped>
.shell {
  min-height: 100vh;
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
}

.shell__backdrop {
  display: none;
}

.shell__sidebar {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 1.5);
  height: 100vh;
  position: sticky;
  top: 0;
  padding: calc(var(--step) * 2.5);
  background: var(--surface-soft);
  border-right: 1px solid var(--border);
}

.brand {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 0 4px;
}

.brand__mark {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: var(--accent);
  color: var(--accent-contrast);
}

.brand__mark svg {
  width: 14px;
  height: 14px;
}

.brand__name {
  flex: 1;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.brand__theme {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--text-faint);
  transition: background-color 0.18s var(--ease), color 0.18s var(--ease);
}

.brand__theme svg {
  width: 15px;
  height: 15px;
}

.brand__theme:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.main-nav {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.main-nav__item {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  color: var(--text-soft);
  font-size: 13px;
  transition: background-color 0.18s var(--ease), color 0.18s var(--ease);
}

.main-nav__item svg {
  width: 15px;
  height: 15px;
  opacity: 0.85;
}

.main-nav__item:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.main-nav__item--active {
  background: var(--surface);
  color: var(--text);
  font-weight: 500;
  box-shadow: var(--shadow);
}

.account {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--step);
  margin-top: auto;
  padding-top: var(--step);
  border-top: 1px solid var(--border);
}

.account__button {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px;
  border-radius: var(--radius-sm);
  transition: background-color 0.18s var(--ease);
}

.account__button:hover {
  background: var(--surface-hover);
}

.account__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 500;
  text-align: left;
}

.account__chevron {
  width: 14px;
  height: 14px;
  color: var(--text-faint);
}

.account__menu {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 0;
  right: 0;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-lifted);
  z-index: 20;
}

.account__email {
  padding: 4px 8px 8px;
  color: var(--text-faint);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.account__item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--step);
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  text-align: left;
}

.account__item:hover {
  background: var(--surface-hover);
}

.account__item--danger {
  color: var(--danger);
}

kbd {
  padding: 1px 5px;
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-faint);
  font-family: var(--font);
  font-size: 10px;
}

.shell__main {
  min-width: 0;
}

@media (max-width: 900px) {
  .shell {
    grid-template-columns: 1fr;
  }

  .shell__sidebar {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    width: var(--sidebar-width);
    z-index: 40;
    transform: translateX(-100%);
    transition: transform 0.22s var(--ease);
  }

  .shell--drawer .shell__sidebar {
    transform: translateX(0);
    box-shadow: var(--shadow-lifted);
  }

  .shell--drawer .shell__backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 30;
    background: rgba(0, 0, 0, 0.3);
  }
}
</style>
