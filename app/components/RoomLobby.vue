<script setup lang="ts">
import { renderSVG } from 'uqr'
import { BOT_LEVELS, MAX_PLAYERS, type BotLevel } from '#shared/engine'
import type { RoomView } from '#shared/rooms'

const props = defineProps<{ room: RoomView; myId: string; isHost: boolean }>()
defineEmits<{ start: []; remove: [memberId: string]; addBot: [level: BotLevel] }>()

const level = ref<BotLevel>('medium')

const link = computed(() => `${location.origin}/r/${props.room.code}`)
// Feste Farben: QR-Codes müssen auch im Dark Mode dunkel auf hell sein.
const qr = computed(() => renderSVG(link.value, { border: 2, whiteColor: '#ffffff', blackColor: '#161a18' }))
const copied = ref(false)

async function share() {
  try {
    if (navigator.share) return await navigator.share({ title: 'Paschwerk', text: 'Spiel mit!', url: link.value })
    await navigator.clipboard.writeText(link.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // Teilen abgebrochen
  }
}
</script>

<template>
  <h1 class="mt-4 text-lg font-semibold text-muted">Raum-Code</h1>
  <p class="text-5xl font-black tracking-[0.12em] select-text">{{ room.code }}</p>

  <!-- eslint-disable-next-line vue/no-v-html -- selbst erzeugtes SVG -->
  <div class="mt-5 w-48 overflow-hidden rounded-sm [&_svg]:block [&_svg]:w-full" role="img" aria-label="QR-Code zum Beitreten" v-html="qr" />
  <button type="button" class="mt-3 h-12 rounded-sm border border-ink font-semibold" @click="share">
    {{ copied ? 'Link kopiert' : 'Einladung teilen' }}
  </button>

  <h2 class="mt-6 text-lg font-semibold">Dabei ({{ room.members.length }} von {{ MAX_PLAYERS }})</h2>
  <ul class="mt-2 divide-y divide-line border-y border-line" aria-live="polite">
    <li v-for="member in room.members" :key="member.id" class="flex min-h-12 items-center justify-between gap-3">
      <span class="truncate">
        {{ member.name }}
        <span v-if="member.bot" class="text-muted">(KI, {{ LEVEL_LABELS[member.bot] }})</span>
        <span v-else-if="member.id === myId" class="text-muted">(du)</span>
        <span v-else-if="member.id === room.hostId" class="text-muted">(Gastgeber)</span>
      </span>
      <button
        v-if="isHost || member.id === myId"
        type="button"
        class="h-12 shrink-0 px-2 text-muted"
        :aria-label="member.id === myId ? 'Raum verlassen' : `${member.name} entfernen`"
        @click="$emit('remove', member.id)"
      >
        {{ member.id === myId ? 'Verlassen' : 'Entfernen' }}
      </button>
    </li>
  </ul>

  <div v-if="isHost && room.members.length < MAX_PLAYERS" class="mt-3 flex gap-2">
    <select v-model="level" aria-label="Stärke der KI" class="field flex-1">
      <option v-for="option in BOT_LEVELS" :key="option" :value="option">{{ LEVEL_LABELS[option] }}</option>
    </select>
    <button type="button" class="h-12 shrink-0 rounded-sm border border-ink px-4 font-semibold" @click="$emit('addBot', level)">
      KI hinzufügen
    </button>
  </div>

  <div class="mt-auto pt-6">
    <button v-if="isHost" type="button" class="btn w-full" :disabled="room.members.length < 2" @click="$emit('start')">
      {{ room.members.length < 2 ? 'Warte auf Mitspieler' : 'Spiel starten' }}
    </button>
    <p v-else class="text-center text-muted">Der Gastgeber startet das Spiel.</p>
  </div>
</template>
