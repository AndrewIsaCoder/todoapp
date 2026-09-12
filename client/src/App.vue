<script setup lang="ts">
import { onMounted, watch } from 'vue'
import { Analytics } from '@vercel/analytics/vue'
import CommandPalette from '@/components/CommandPalette.vue'
import ToastStack from '@/components/ToastStack.vue'
import { useAuthStore } from '@/stores/auth'
import { useRealtimeStore } from '@/stores/realtime'
import { useSettingsStore } from '@/stores/settings'
import { usePresence } from '@/lib/presence'

const auth = useAuthStore()
const realtime = useRealtimeStore()

// Semnalul „sunt aici” din care panoul de administrare știe cine e online.
usePresence()

// Tema și accentul se aplică din prima cadră, din copia locală a preferințelor.
const settings = useSettingsStore()

onMounted(() => {
  settings.apply()
  if (auth.initialising) auth.restore()
})

// Conexiunea live urmează starea de autentificare.
watch(
  () => auth.isAuthenticated,
  (authenticated) => (authenticated ? realtime.connect() : realtime.disconnect()),
  { immediate: true }
)
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition name="fade" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>

  <CommandPalette v-if="auth.isAuthenticated" />
  <ToastStack />
  <Analytics />
</template>
