<script setup lang="ts">
import { computed } from 'vue'

/**
 * Ceasul din pagina de focus.
 *
 * Cadranul are 60 de gradații, un arc care se golește pe măsură ce trece
 * sesiunea și un ac care arată exact cât a rămas. În mijloc stă timpul rămas,
 * iar dedesubt ora curentă — de acolo vine senzația de ceas adevărat.
 */
const props = withDefaults(
  defineProps<{
    /** Cât din sesiune s-a consumat, între 0 și 1. */
    progress: number
    /** Timpul rămas, deja formatat (25:00). */
    time: string
    label: string
    running?: boolean
    /** Ora curentă, ca text scurt. */
    clock?: string
    size?: number
  }>(),
  { running: false, clock: '', size: 260 }
)

const RADIUS = 104
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** Arcul rămas: pornește plin și se golește. */
const dashOffset = computed(() => CIRCUMFERENCE * Math.min(1, Math.max(0, props.progress)))

/** Unghiul acului, în grade, pornind de la ora 12. */
const handAngle = computed(() => Math.min(1, Math.max(0, props.progress)) * 360)

const ticks = Array.from({ length: 60 }, (unused, index) => ({
  index,
  angle: index * 6,
  major: index % 5 === 0
}))
</script>

<template>
  <div class="clock" :class="{ 'clock--running': running }" :style="{ width: `${size}px` }">
    <svg viewBox="0 0 240 240" role="img" :aria-label="`${label}, ${time} rămase`">
      <circle class="clock__face" cx="120" cy="120" :r="RADIUS + 14" />

      <g class="clock__ticks">
        <line
          v-for="tick in ticks"
          :key="tick.index"
          :class="{ 'clock__tick--major': tick.major }"
          x1="120"
          :y1="tick.major ? 22 : 25"
          x2="120"
          y2="31"
          :transform="`rotate(${tick.angle} 120 120)`"
        />
      </g>

      <circle
        class="clock__track"
        cx="120"
        cy="120"
        :r="RADIUS"
        :stroke-dasharray="CIRCUMFERENCE"
      />
      <circle
        class="clock__progress"
        cx="120"
        cy="120"
        :r="RADIUS"
        :stroke-dasharray="CIRCUMFERENCE"
        :stroke-dashoffset="dashOffset"
        transform="rotate(-90 120 120)"
      />

      <g class="clock__hand" :transform="`rotate(${handAngle} 120 120)`">
        <line x1="120" y1="120" x2="120" y2="36" />
        <circle cx="120" cy="120" r="5" />
      </g>
    </svg>

    <div class="clock__center">
      <p class="clock__time numeric">{{ time }}</p>
      <p class="clock__label">{{ label }}</p>
      <p v-if="clock" class="clock__now numeric">{{ clock }}</p>
    </div>
  </div>
</template>

<style scoped>
.clock {
  position: relative;
  aspect-ratio: 1;
  max-width: 100%;
}

.clock svg {
  width: 100%;
  height: 100%;
}

.clock__face {
  fill: var(--surface);
  stroke: var(--border);
  stroke-width: 1;
}

.clock__ticks line {
  stroke: var(--border-strong);
  stroke-width: 1;
  opacity: 0.55;
}

.clock__ticks .clock__tick--major {
  stroke: var(--text-faint);
  stroke-width: 2;
  opacity: 1;
}

.clock__track,
.clock__progress {
  fill: none;
  stroke-width: 6;
  stroke-linecap: round;
}

.clock__track {
  stroke: var(--surface-soft);
}

.clock__progress {
  stroke: var(--accent);
  transition: stroke-dashoffset 0.4s linear;
}

.clock__hand line {
  stroke: var(--accent);
  stroke-width: 2.5;
  stroke-linecap: round;
}

.clock__hand circle {
  fill: var(--accent);
}

.clock__hand {
  transition: transform 0.4s linear;
}

.clock__center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: none;
}

.clock__time {
  font-size: 42px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.clock__label {
  color: var(--text-soft);
  font-size: 12px;
  font-weight: 500;
}

.clock__now {
  margin-top: 6px;
  color: var(--text-faint);
  font-size: 11px;
}

/* Pulsul discret arată dintr-o privire că sesiunea rulează. */
.clock--running .clock__progress {
  animation: breathe 3.2s var(--ease) infinite;
}

@keyframes breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.72;
  }
}
</style>
