<script setup lang="ts">
const game = useGameStore()
const mode = ref<'local' | 'online'>('local')
const MODES = [
  { id: 'local', label: 'Ein Gerät' },
  { id: 'online', label: 'Online' },
] as const

game.resumeLocal()
onBeforeUnmount(game.disconnect)
</script>

<template>
  <div class="flex flex-1 flex-col">
    <ResultView
      v-if="game.state?.status === 'finished'"
      can-restart
      home-label="Zum Start"
      @restart="game.startLocal(game.state.players)"
      @home="game.endLocal()"
    />
    <GameView v-else-if="game.state" leave-label="Spiel beenden" @leave="game.endLocal()" />
    <template v-else>
      <h1 class="mt-8 text-5xl font-black tracking-tight">Paschwerk</h1>
      <p class="mt-2 text-muted">Fünf Würfel, drei Würfe, ohne Installation.</p>
      <div class="mt-8 grid grid-cols-2 rounded-sm border border-ink p-1" role="group" aria-label="Spielmodus">
        <button
          v-for="option in MODES"
          :key="option.id"
          type="button"
          :aria-pressed="mode === option.id"
          class="h-11 rounded-xs font-semibold"
          :class="mode === option.id && 'bg-ink text-ground'"
          @click="mode = option.id"
        >
          {{ option.label }}
        </button>
      </div>
      <LocalSetup v-if="mode === 'local'" @start="game.startLocal" />
      <OnlineSetup v-else />
    </template>
  </div>
</template>
