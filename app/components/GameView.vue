<script setup lang="ts">
import { computed, ref } from 'vue'
import { LOWER, MAX_ROLLS, scoreFor, totals, UPPER, UPPER_BONUS_THRESHOLD } from '#shared/engine'

defineProps<{ leaveLabel: string }>()
defineEmits<{ leave: [] }>()

const game = useGameStore()
const state = computed(() => game.state!)
const active = computed(() => game.active!)
const sums = computed(() => totals(active.value))
const rollsLeft = computed(() => MAX_ROLLS - state.value.rollsUsed)
const lastMove = computed(() => {
  const move = state.value.lastMove
  const name = state.value.players.find((p) => p.id === move?.playerId)?.name
  return move && name ? `${name}: ${LABELS[move.category]}, ${move.points} ${move.points === 1 ? 'Punkt' : 'Punkte'}` : ''
})
const confirmLeave = ref(false)
const myTurn = computed(() => !!game.myId && game.canAct)

const columns = computed(() =>
  [UPPER, LOWER].map((categories) =>
    categories.map((category) => {
      const used = active.value.card[category]
      const { dice, rules } = state.value
      return {
        category,
        used,
        preview: used === undefined && dice ? scoreFor(dice, category, active.value, rules) : null,
      }
    }),
  ),
)
</script>

<template>
  <header class="flex items-center justify-between gap-3">
    <h1 class="truncate text-2xl font-black" aria-live="polite">{{ myTurn ? 'Du bist dran' : active.name }}</h1>
    <div v-if="confirmLeave" class="flex shrink-0 gap-2">
      <button type="button" class="h-11 px-3 font-semibold text-signal" @click="$emit('leave')">Beenden</button>
      <button type="button" class="h-11 px-3" @click="confirmLeave = false">Weiter</button>
    </div>
    <button v-else type="button" class="h-11 shrink-0 px-2 text-muted" @click="confirmLeave = true">{{ leaveLabel }}</button>
  </header>

  <ul class="mt-2 flex gap-4 overflow-x-auto border-y border-line py-2 text-sm">
    <li
      v-for="(player, i) in state.players"
      :key="player.id"
      class="shrink-0"
      :class="i === state.current ? 'font-bold' : 'text-muted'"
    >
      {{ player.name }} <span class="tabular-nums">{{ totals(player).total }}</span>
    </li>
  </ul>

  <div class="mt-4 grid grid-cols-2 gap-x-3">
    <div v-for="(column, c) in columns" :key="c" class="space-y-1.5">
      <button
        v-for="field in column"
        :key="field.category"
        type="button"
        :disabled="field.preview === null || !game.canAct"
        class="flex h-11 w-full items-center justify-between rounded-sm border px-3 text-left"
        :class="field.used === undefined ? 'border-line bg-panel' : 'border-transparent'"
        @click="game.score(field.category)"
      >
        <span>{{ LABELS[field.category] }}</span>
        <span v-if="field.used !== undefined" class="font-bold tabular-nums">{{ field.used }}</span>
        <span v-else-if="field.preview" class="font-semibold text-signal tabular-nums">+{{ field.preview }}</span>
        <span v-else-if="field.preview === 0" class="text-muted tabular-nums">0</span>
      </button>
      <p v-if="c === 0" class="flex h-11 items-center justify-between px-3 text-sm text-muted">
        <span>Bonus</span>
        <span class="tabular-nums">{{ sums.upperBonus ? `+${sums.upperBonus}` : `${sums.upper}/${UPPER_BONUS_THRESHOLD}` }}</span>
      </p>
    </div>
  </div>

  <div class="mt-auto pt-5">
    <div class="grid grid-cols-5 gap-2.5">
      <DieButton
        v-for="(held, i) in state.held"
        :key="i"
        :index="i"
        :value="state.dice?.[i] ?? null"
        :held="held"
        :disabled="!state.dice || rollsLeft === 0 || !game.canAct"
        @toggle="game.toggleHold(i)"
      />
    </div>
    <p class="mt-3 text-center text-sm text-muted">
      <template v-if="lastMove && !state.dice">{{ lastMove }}</template>
      <template v-else-if="game.botTurn">{{ active.name }} überlegt</template>
      <template v-else-if="!game.canAct">{{ active.name }} ist am Zug</template>
      <template v-else-if="!state.dice">Bereit für den ersten Wurf</template>
      <template v-else-if="rollsLeft">Würfel antippen zum Halten oder Feld wählen</template>
      <template v-else>Wähle ein Feld</template>
    </p>
    <button v-if="game.botTurn && !game.myId" type="button" class="btn mt-3 w-full" @click="game.skipBot()">
      Zug überspringen
    </button>
    <button
      v-else
      type="button"
      class="btn mt-3 w-full"
      :disabled="rollsLeft === 0 || state.held.every(Boolean) || !game.canAct"
      @click="game.roll()"
    >
      {{ rollsLeft ? `Würfeln (noch ${rollsLeft})` : 'Keine Würfe mehr' }}
    </button>
  </div>
</template>
