<script setup lang="ts">
import { BOT_LEVELS, MAX_PLAYERS, type BotLevel, type PlayerSetup } from '#shared/engine'
import { freeBotName, NAME_MAX } from '#shared/rooms'

const emit = defineEmits<{ start: [players: Omit<PlayerSetup, 'id'>[]] }>()

interface Row {
  id: number
  name: string
  level: BotLevel | null
}

let nextId = 2
const rows = ref<Row[]>([
  { id: 0, name: '', level: null },
  { id: 1, name: '', level: null },
])
const names = computed(() => rows.value.map((row, i) => row.name.trim() || `Spieler ${i + 1}`))
const hasHuman = computed(() => rows.value.some((row) => !row.level))

function add(level: BotLevel | null) {
  rows.value.push({ id: nextId++, name: level ? freeBotName(names.value) : '', level })
}

function start() {
  emit(
    'start',
    rows.value.map(({ level }, i) => {
      const name = names.value[i]!
      return level ? { name, kind: 'bot', level } : { name, kind: 'human' }
    }),
  )
}
</script>

<template>
  <form class="mt-6 flex flex-1 flex-col" @submit.prevent="start">
    <h2 class="text-lg font-semibold">Wer spielt mit?</h2>
    <ul class="mt-3 space-y-2">
      <li v-for="(row, i) in rows" :key="row.id" class="flex gap-2">
        <template v-if="row.level">
          <span class="flex h-12 min-w-0 flex-1 items-center truncate px-3">{{ row.name }} <span class="ml-1.5 text-muted">KI</span></span>
          <select v-model="row.level" :aria-label="`Stärke von ${row.name}`" class="field w-32! shrink-0">
            <option v-for="option in BOT_LEVELS" :key="option" :value="option">{{ LEVEL_LABELS[option] }}</option>
          </select>
        </template>
        <input
          v-else
          v-model="row.name"
          :aria-label="`Name von Spieler ${i + 1}`"
          :placeholder="`Spieler ${i + 1}`"
          :maxlength="NAME_MAX"
          autocomplete="off"
          class="field flex-1"
        />
        <button
          v-if="rows.length > 1"
          type="button"
          :aria-label="`${names[i]} entfernen`"
          class="size-12 shrink-0 rounded-sm border border-line text-xl"
          @click="rows.splice(i, 1)"
        >
          ×
        </button>
      </li>
    </ul>
    <div v-if="rows.length < MAX_PLAYERS" class="mt-2 grid grid-cols-2 gap-2">
      <button type="button" aria-label="Mensch hinzufügen" class="h-12 rounded-sm border border-dashed border-muted font-medium" @click="add(null)">
        + Mensch
      </button>
      <button type="button" aria-label="KI hinzufügen" class="h-12 rounded-sm border border-dashed border-muted font-medium" @click="add('medium')">
        + KI
      </button>
    </div>
    <div class="mt-auto pt-6">
      <p v-if="!hasHuman" class="mb-3 text-center text-muted">Mindestens ein Mensch muss mitspielen.</p>
      <button type="submit" class="btn w-full" :disabled="!hasHuman">Spiel starten</button>
    </div>
  </form>
</template>
