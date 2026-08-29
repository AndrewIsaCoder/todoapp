<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div style="padding: 40px">
    <p class="eyebrow">Provizoriu</p>
    <h1>Salut, {{ auth.user?.name }}</h1>
    <button class="btn btn--outline" @click="auth.logout()">Ieși din cont</button>
  </div>
</template>
