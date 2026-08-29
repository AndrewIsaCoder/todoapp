<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{ name: string; hue: number; size?: number; title?: string }>(),
  { size: 26 }
)

/** Inițialele: prima literă din primele două cuvinte ale numelui. */
const initials = computed(() =>
  props.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
)
</script>

<template>
  <span
    class="avatar"
    :style="{ '--h': hue, width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.4}px` }"
    :title="title ?? name"
    :aria-label="name"
  >
    {{ initials }}
  </span>
</template>

<style scoped>
.avatar {
  flex-shrink: 0;
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  background: hsl(var(--h) 40% 88%);
  color: hsl(var(--h) 45% 26%);
  font-weight: 500;
  letter-spacing: 0.01em;
  user-select: none;
}

@media (prefers-color-scheme: dark) {
  .avatar {
    background: hsl(var(--h) 24% 26%);
    color: hsl(var(--h) 45% 84%);
  }
}
</style>
