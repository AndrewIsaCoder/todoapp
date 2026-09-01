<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/lib/api'
import { LANDING_ROUTES } from '@/lib/preferences'
import { useAuthStore } from '@/stores/auth'
import AuthLayout from '@/components/AuthLayout.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const email = ref('')
const password = ref('')
const formError = ref('')

async function submit() {
  formError.value = ''

  try {
    const user = await auth.login({ email: email.value.trim(), password: password.value })

    // Pagina cerută înainte de autentificare, altfel cea aleasă în setări.
    const redirect =
      typeof route.query.redirect === 'string'
        ? route.query.redirect
        : LANDING_ROUTES[user.preferences.landing]

    router.push(redirect)
  } catch (error) {
    formError.value =
      error instanceof ApiError ? error.message : 'Serverul nu răspunde. Încearcă din nou.'
  }
}
</script>

<template>
  <AuthLayout
    title="Bine ai revenit"
    subtitle="Autentifică-te ca să continui cu proiectele echipei."
  >
    <form class="form" @submit.prevent="submit">
      <div class="field">
        <label class="field__label" for="email">Email</label>
        <input
          id="email"
          v-model="email"
          class="input"
          type="email"
          autocomplete="email"
          required
          placeholder="nume@exemplu.ro"
        />
      </div>

      <div class="field">
        <label class="field__label" for="password">Parolă</label>
        <input
          id="password"
          v-model="password"
          class="input"
          type="password"
          autocomplete="current-password"
          required
          placeholder="••••••••"
        />
      </div>

      <p v-if="formError" class="form-error">{{ formError }}</p>

      <button class="btn btn--primary btn--block" type="submit" :disabled="auth.loading">
        {{ auth.loading ? 'Se verifică…' : 'Intră în cont' }}
      </button>
    </form>

    <template #footer>
      Nu ai cont?
      <RouterLink class="link" to="/inregistrare">Creează unul</RouterLink>
    </template>
  </AuthLayout>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
}

.link {
  color: var(--text);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: var(--border-strong);
}

.link:hover {
  text-decoration-color: var(--text);
}
</style>
