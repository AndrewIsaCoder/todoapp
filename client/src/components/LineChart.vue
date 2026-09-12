<script setup lang="ts">
import { computed, ref } from 'vue'

/**
 * Grafic cu linie și zonă umplută, desenat în SVG.
 * Trecerea cu mouse-ul peste grafic arată valoarea zilei celei mai apropiate.
 */
const props = withDefaults(
  defineProps<{
    data: { label: string; value: number }[]
    unit?: string
    height?: number
    /** Culoarea liniei, ca variabilă CSS. */
    color?: string
  }>(),
  { unit: '', height: 140, color: 'var(--accent)' }
)

const WIDTH = 600
const PADDING = 8

const hover = ref<number | null>(null)

const max = computed(() => Math.max(1, ...props.data.map((point) => point.value)))

const points = computed(() => {
  const count = Math.max(1, props.data.length - 1)
  return props.data.map((point, index) => ({
    x: PADDING + (index / count) * (WIDTH - PADDING * 2),
    y: PADDING + (1 - point.value / max.value) * (props.height - PADDING * 2),
    ...point
  }))
})

const line = computed(() => points.value.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(' '))

const area = computed(() => {
  const list = points.value
  if (!list.length) return ''
  const bottom = props.height - PADDING
  return `${line.value} L${list[list.length - 1].x},${bottom} L${list[0].x},${bottom} Z`
})

const active = computed(() => (hover.value === null ? null : points.value[hover.value]))

function onMove(event: MouseEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  const ratio = (event.clientX - box.left) / box.width
  hover.value = Math.round(ratio * Math.max(0, props.data.length - 1))
}
</script>

<template>
  <div class="line">
    <svg
      :viewBox="`0 0 ${WIDTH} ${height}`"
      preserveAspectRatio="none"
      :style="{ height: `${height}px`, '--line': color }"
      role="img"
      :aria-label="`Grafic cu ${data.length} valori, maximum ${max}${unit ? ' ' + unit : ''}`"
      @mousemove="onMove"
      @mouseleave="hover = null"
    >
      <line
        v-for="step in 3"
        :key="step"
        class="line__grid"
        :x1="PADDING"
        :x2="WIDTH - PADDING"
        :y1="PADDING + ((step - 1) / 2) * (height - PADDING * 2)"
        :y2="PADDING + ((step - 1) / 2) * (height - PADDING * 2)"
      />
      <path class="line__area" :d="area" />
      <path class="line__stroke" :d="line" vector-effect="non-scaling-stroke" />
      <line
        v-if="active"
        class="line__cursor"
        :x1="active.x"
        :x2="active.x"
        :y1="PADDING"
        :y2="height - PADDING"
        vector-effect="non-scaling-stroke"
      />
    </svg>

    <div class="line__legend">
      <span>{{ data[0]?.label }}</span>
      <span v-if="active" class="line__value numeric">
        {{ active.label }} · <strong>{{ active.value }}</strong> {{ unit }}
      </span>
      <span v-else class="muted">max {{ max }} {{ unit }}</span>
      <span>{{ data[data.length - 1]?.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.line svg {
  display: block;
  width: 100%;
  cursor: crosshair;
}

.line__grid {
  stroke: var(--border);
  stroke-dasharray: 3 4;
  vector-effect: non-scaling-stroke;
}

.line__area {
  fill: var(--line);
  opacity: 0.1;
}

.line__stroke {
  fill: none;
  stroke: var(--line);
  stroke-width: 2;
  stroke-linejoin: round;
}

.line__cursor {
  stroke: var(--text-faint);
  stroke-width: 1;
}

.line__legend {
  display: flex;
  justify-content: space-between;
  gap: var(--step);
  margin-top: 6px;
  color: var(--text-faint);
  font-size: 11px;
}

.line__value {
  color: var(--text-soft);
}

.line__value strong {
  color: var(--text);
}
</style>
