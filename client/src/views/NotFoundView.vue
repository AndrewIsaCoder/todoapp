<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
</script>

<template>
  <div class="missing">
    <p class="eyebrow">Eroare 404</p>
    <h1 class="missing__title">Pagina nu există</h1>
    <p class="missing__text">Linkul pe care l-ai deschis nu duce nicăieri.</p>
    <RouterLink class="btn btn--outline" :to="auth.isAuthenticated ? '/proiecte' : '/autentificare'">
      Înapoi în aplicație
    </RouterLink>
  </div>
</template>

<style scoped>
.missing {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--step);
  text-align: center;
  padding: calc(var(--step) * 3);
}

.missing__title {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.missing__text {
  margin-bottom: var(--step);
  color: var(--text-soft);
  font-size: 14px;
}
</style>
