<script setup lang="ts">
import { computed } from 'vue'
import { formatClock } from '@/lib/format'
import { PHASE_LABELS, useTimerStore } from '@/stores/timer'

/**
 * Cronometrul din bara laterală: se vede tot timpul cât rulează o sesiune,
 * indiferent de pagina deschisă. Apăsarea pe cifre duce la pagina de focus.
 */
const timer = useTimerStore()

const time = computed(() => formatClock(timer.remaining))
const dash = computed(() => 2 * Math.PI * 9)
</script>

<template>
  <RouterLink
    v-if="!timer.isIdle || timer.running"
    class="badge"
    :class="{ 'badge--running': timer.running }"
    to="/focus"
  >
    <svg class="badge__ring" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" class="badge__track" :stroke-dasharray="dash" />
      <circle
        cx="12"
        cy="12"
        r="9"
        class="badge__progress"
        :stroke-dasharray="dash"
        :stroke-dashoffset="dash * timer.progress"
        transform="rotate(-90 12 12)"
      />
    </svg>

    <span class="badge__text">
      <span class="badge__time numeric">{{ time }}</span>
      <span class="badge__phase">{{ timer.taskTitle ?? PHASE_LABELS[timer.phase] }}</span>
    </span>

    <button
      type="button"
      class="badge__action"
      :title="timer.running ? 'Pune pe pauză' : 'Pornește'"
      @click.prevent.stop="timer.toggle()"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path v-if="timer.running" d="M6 4v8M10 4v8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <path v-else d="M5.5 3.8l6.2 4.2-6.2 4.2z" fill="currentColor" />
      </svg>
      <span class="sr-only">{{ timer.running ? 'Pune pe pauză' : 'Pornește' }}</span>
    </button>
  </RouterLink>
</template>

<style scoped>
.badge {
  display: flex;
  align-items: center;
  gap: var(--step);
  padding: 6px 8px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  transition: border-color 0.18s var(--ease);
}

.badge:hover {
  border-color: var(--border-strong);
}

.badge--running {
  border-color: var(--accent);
}

.badge__ring {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
}

.badge__track,
.badge__progress {
  fill: none;
  stroke-width: 2.5;
}

.badge__track {
  stroke: var(--surface-soft);
}

.badge__progress {
  stroke: var(--accent);
  stroke-linecap: round;
  transition: stroke-dashoffset 0.4s linear;
}

.badge__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.badge__time {
  font-size: 13px;
  font-weight: 600;
}

.badge__phase {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-faint);
  font-size: 11px;
}

.badge__action {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--text-soft);
}

.badge__action:hover {
  background: var(--surface-hover);
  color: var(--text);
}

.badge__action svg {
  width: 14px;
  height: 14px;
}
</style>
