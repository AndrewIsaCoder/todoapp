<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppAvatar from '@/components/AppAvatar.vue'
import ProjectSidebar from '@/components/ProjectSidebar.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'

const auth = useAuthStore()
const projects = useProjectsStore()
const ui = useUiStore()
const router = useRouter()

const menuOpen = ref(false)

onMounted(() => {
  if (!projects.loaded) projects.fetchAll()
})

async function logout() {
  await auth.logout()
  router.push('/autentificare')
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
      </div>

      <ProjectSidebar />

      <div class="account">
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
            <button type="button" class="account__item" @click="ui.toggleCommandPalette(true)">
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
  gap: calc(var(--step) * 2);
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
  font-weight: 600;
  letter-spacing: -0.01em;
}

.account {
  position: relative;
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
