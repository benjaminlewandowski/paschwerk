<script setup lang="ts">
import type { Die } from '#shared/engine'

defineProps<{ value: Die | null; held: boolean; index: number; disabled: boolean }>()
defineEmits<{ toggle: [] }>()

// Belegte Felder im 3×3-Raster, je Augenzahl.
const PIPS: Record<Die, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    :aria-pressed="held"
    :aria-label="value ? `Würfel ${index + 1}: ${value}${held ? ', gehalten' : ''}` : `Würfel ${index + 1}, noch nicht geworfen`"
    class="aspect-square min-w-0 rounded-md border-2 transition-transform motion-reduce:transition-none"
    :class="held ? '-translate-y-1.5 border-signal bg-signal text-ground' : 'border-ink bg-panel text-ink'"
    @click="$emit('toggle')"
  >
    <svg v-if="value" viewBox="0 0 30 30" class="block size-full" fill="currentColor" aria-hidden="true">
      <circle v-for="cell in PIPS[value]" :key="cell" :cx="7 + (cell % 3) * 8" :cy="7 + Math.floor(cell / 3) * 8" r="3" />
    </svg>
  </button>
</template>
