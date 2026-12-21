<script setup lang="ts">
import { computed } from 'vue'
import { ranking } from '#shared/engine'

defineProps<{ canRestart: boolean; homeLabel: string }>()
defineEmits<{ restart: []; home: [] }>()

const game = useGameStore()
const ranked = computed(() => ranking(game.state!.players))
const winners = computed(() => ranked.value.filter((r) => r.rank === 1).map((r) => r.player.name))
</script>

<template>
  <h1 class="mt-8 text-4xl font-black text-balance">
    {{ winners.length > 1 ? `Gleichstand: ${winners.join(' und ')}` : `${winners[0]} gewinnt` }}
  </h1>
  <ol class="mt-8 divide-y divide-line border-y border-line">
    <li v-for="entry in ranked" :key="entry.player.id" class="flex h-14 items-center gap-4 text-lg">
      <span class="w-6 text-muted tabular-nums">{{ entry.rank }}</span>
      <span class="flex-1 truncate">{{ entry.player.name }}</span>
      <span class="font-bold tabular-nums">{{ entry.total }}</span>
    </li>
  </ol>
  <div class="mt-auto grid gap-2">
    <button v-if="canRestart" type="button" class="btn" @click="$emit('restart')">Revanche</button>
    <p v-else class="text-center text-muted">Der Gastgeber kann eine Revanche starten.</p>
    <button type="button" class="min-h-12 font-medium" @click="$emit('home')">{{ homeLabel }}</button>
  </div>
</template>
