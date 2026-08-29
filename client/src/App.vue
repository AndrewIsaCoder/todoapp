<script setup lang="ts">
import { onMounted, watch } from 'vue'
import ToastStack from '@/components/ToastStack.vue'
import { useAuthStore } from '@/stores/auth'
import { useRealtimeStore } from '@/stores/realtime'

const auth = useAuthStore()
const realtime = useRealtimeStore()

onMounted(() => {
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

  <ToastStack />
</template>
