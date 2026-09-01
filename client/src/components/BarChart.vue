<script setup lang="ts">
import { computed } from 'vue'

/**
 * Grafic cu bare, desenat din elemente obișnuite — fără bibliotecă de grafice.
 * Barele goale rămân vizibile ca o linie subțire, ca ritmul zilelor să se vadă.
 */
const props = withDefaults(
  defineProps<{
    data: { label: string; value: number; caption?: string; highlight?: boolean }[]
    /** Text pentru cititoarele de ecran și pentru tooltip. */
    unit?: string
    height?: number
  }>(),
  { unit: '', height: 120 }
)

const max = computed(() => Math.max(1, ...props.data.map((point) => point.value)))
const heightOf = (value: number) => `${Math.max(2, Math.round((value / max.value) * 100))}%`
</script>

<template>
  <div class="chart" :style="{ height: `${height}px` }">
    <div
      v-for="(point, index) in data"
      :key="index"
      class="chart__col"
      :title="`${point.caption ?? point.label}: ${point.value}${unit ? ' ' + unit : ''}`"
    >
      <div class="chart__track">
        <div
          class="chart__bar"
          :class="{ 'chart__bar--empty': point.value === 0, 'chart__bar--highlight': point.highlight }"
          :style="{ height: heightOf(point.value) }"
        />
      </div>
      <span class="chart__label">{{ point.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  display: flex;
  align-items: flex-end;
  gap: 3px;
}

.chart__col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  height: 100%;
}

.chart__track {
  flex: 1;
  display: flex;
  align-items: flex-end;
  width: 100%;
}

.chart__bar {
  width: 100%;
  border-radius: 3px 3px 2px 2px;
  background: var(--accent);
  opacity: 0.85;
  transition: height 0.3s var(--ease);
}

.chart__bar--empty {
  background: var(--border);
}

.chart__bar--highlight {
  opacity: 1;
  box-shadow: 0 0 0 1px var(--surface), 0 0 0 2px var(--accent);
}

.chart__label {
  color: var(--text-faint);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
}
</style>
