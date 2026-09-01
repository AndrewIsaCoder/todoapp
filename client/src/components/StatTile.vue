<script setup lang="ts">
/** Cifră mare cu etichetă, folosită în panou, statistici și profil. */
withDefaults(
  defineProps<{
    label: string
    value: string | number
    hint?: string
    tone?: 'plain' | 'accent' | 'danger' | 'ok'
    to?: string
  }>(),
  { hint: '', tone: 'plain', to: '' }
)
</script>

<template>
  <component
    :is="to ? 'RouterLink' : 'div'"
    :to="to || undefined"
    class="tile stat"
    :class="[`stat--${tone}`, { 'stat--link': to }]"
  >
    <p class="stat__label">{{ label }}</p>
    <p class="stat__value numeric">{{ value }}</p>
    <p v-if="hint" class="stat__hint">{{ hint }}</p>
    <slot />
  </component>
</template>

<style scoped>
.stat {
  display: block;
}

.stat--link {
  transition: border-color 0.18s var(--ease), transform 0.18s var(--ease);
}

.stat--link:hover {
  border-color: var(--border-strong);
  transform: translateY(-1px);
}

.stat__label {
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 500;
}

.stat__value {
  margin-top: 2px;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.stat__hint {
  color: var(--text-faint);
  font-size: 12px;
}

.stat--accent .stat__value {
  color: var(--accent);
}

.stat--danger .stat__value {
  color: var(--danger);
}

.stat--ok .stat__value {
  color: var(--ok);
}
</style>
