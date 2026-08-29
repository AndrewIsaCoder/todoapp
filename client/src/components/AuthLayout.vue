<script setup lang="ts">
defineProps<{ title: string; subtitle: string }>()
</script>

<template>
  <div class="auth">
    <main class="auth__panel">
      <div class="auth__brand">
        <span class="auth__mark" aria-hidden="true">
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
        TaskFlow
      </div>

      <header class="auth__head">
        <h1 class="auth__title">{{ title }}</h1>
        <p class="auth__subtitle">{{ subtitle }}</p>
      </header>

      <slot />

      <footer class="auth__footer">
        <slot name="footer" />
      </footer>
    </main>

    <aside class="auth__aside" aria-hidden="true">
      <p class="auth__quote">
        Sarcinile echipei, într-un singur loc — cu prioritate, responsabil și termen clar.
      </p>
      <ul class="auth__points">
        <li>Proiecte partajate cu roluri</li>
        <li>Sincronizare instantanee între membri</li>
        <li>Jurnal complet de activitate</li>
      </ul>
    </aside>
  </div>
</template>

<style scoped>
.auth {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.auth__panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: calc(var(--step) * 3);
  width: 100%;
  max-width: 380px;
  margin: 0 auto;
  padding: calc(var(--step) * 6) calc(var(--step) * 3);
}

.auth__brand {
  display: flex;
  align-items: center;
  gap: var(--step);
  font-weight: 600;
  letter-spacing: -0.01em;
}

.auth__mark {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--accent);
  color: var(--accent-contrast);
}

.auth__mark svg {
  width: 15px;
  height: 15px;
}

.auth__title {
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.auth__subtitle {
  margin-top: 4px;
  color: var(--text-soft);
  font-size: 14px;
}

.auth__footer {
  color: var(--text-soft);
  font-size: 13px;
}

.auth__aside {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: calc(var(--step) * 3);
  padding: calc(var(--step) * 8);
  background: var(--surface-soft);
  border-left: 1px solid var(--border);
}

.auth__quote {
  max-width: 34ch;
  font-size: 20px;
  line-height: 1.45;
  letter-spacing: -0.01em;
}

.auth__points {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--step);
  color: var(--text-soft);
  font-size: 13px;
}

.auth__points li {
  display: flex;
  align-items: center;
  gap: var(--step);
}

.auth__points li::before {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--text-faint);
}

@media (max-width: 860px) {
  .auth {
    grid-template-columns: 1fr;
  }

  .auth__aside {
    display: none;
  }
}
</style>
