<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ApiError } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import AuthLayout from '@/components/AuthLayout.vue'

const auth = useAuthStore()
const router = useRouter()

const name = ref('')
const email = ref('')
const password = ref('')
const formError = ref('')
const fieldErrors = ref<Record<string, string>>({})

const passwordHint = computed(() => {
  if (!password.value) return 'Minim 8 caractere.'
  if (password.value.length < 8) return `Încă ${8 - password.value.length} caractere.`
  return 'Parola are lungimea potrivită.'
})

async function submit() {
  formError.value = ''
  fieldErrors.value = {}

  try {
    await auth.register({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value
    })
    // Conturile noi intră direct în ghidul de bun venit.
    router.push('/bun-venit')
  } catch (error) {
    if (error instanceof ApiError) {
      formError.value = error.message
      for (const detail of error.details ?? []) {
        fieldErrors.value[detail.field] = detail.message
      }
    } else {
      formError.value = 'Serverul nu răspunde. Încearcă din nou.'
    }
  }
}
</script>

<template>
  <AuthLayout title="Creează un cont" subtitle="Ai nevoie doar de un email și o parolă.">
    <form class="form" @submit.prevent="submit">
      <div class="field">
        <label class="field__label" for="name">Nume</label>
        <input
          id="name"
          v-model="name"
          class="input"
          :class="{ 'input--invalid': fieldErrors.name }"
          type="text"
          autocomplete="name"
          required
          placeholder="Andrei Stoian"
        />
        <p v-if="fieldErrors.name" class="form-error">{{ fieldErrors.name }}</p>
      </div>

      <div class="field">
        <label class="field__label" for="email">Email</label>
        <input
          id="email"
          v-model="email"
          class="input"
          :class="{ 'input--invalid': fieldErrors.email }"
          type="email"
          autocomplete="email"
          required
          placeholder="nume@exemplu.ro"
        />
        <p v-if="fieldErrors.email" class="form-error">{{ fieldErrors.email }}</p>
      </div>

      <div class="field">
        <label class="field__label" for="password">Parolă</label>
        <input
          id="password"
          v-model="password"
          class="input"
          :class="{ 'input--invalid': fieldErrors.password }"
          type="password"
          autocomplete="new-password"
          required
          placeholder="••••••••"
        />
        <p class="hint" :class="{ 'form-error': fieldErrors.password }">
          {{ fieldErrors.password ?? passwordHint }}
        </p>
      </div>

      <p v-if="formError" class="form-error">{{ formError }}</p>

      <button class="btn btn--primary btn--block" type="submit" :disabled="auth.loading">
        {{ auth.loading ? 'Se creează contul…' : 'Creează contul' }}
      </button>
    </form>

    <template #footer>
      Ai deja cont?
      <RouterLink class="link" to="/autentificare">Autentifică-te</RouterLink>
    </template>
  </AuthLayout>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: calc(var(--step) * 2);
}

.hint {
  color: var(--text-faint);
  font-size: 12px;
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
