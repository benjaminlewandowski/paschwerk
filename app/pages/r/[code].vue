<script setup lang="ts">
import { NAME_MAX, normalizeCode, type RoomAction } from '#shared/rooms'

definePageMeta({ key: (route) => route.fullPath })

const game = useGameStore()
const code = normalizeCode(String(useRoute().params.code))
const { room, me, isHost, failure, offline, stalled, join, act } = useRoom(code)

const name = ref(rememberedName())
const error = ref('')
const busy = ref(false)

async function run(task: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await task()
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

const submitName = () =>
  run(async () => {
    await join(name.value)
    rememberName(name.value.trim())
  })
const send = (action: RoomAction) => run(() => act(action))

async function remove(memberId: string) {
  const leaving = memberId === me.value?.id
  await send({ type: 'remove', memberId })
  if (leaving && !error.value) {
    saveCredentials(code, null)
    await navigateTo('/')
  }
}

const replaced = computed(() => game.state?.players.find((p) => p.id === me.value?.id)?.kind === 'bot')

/** Der Gastgeber bricht für alle ab. Für andere übernimmt die KI, bis sie zurückkommen. */
async function leaveGame() {
  if (isHost.value) return send({ type: 'abort' })
  if (!replaced.value) await send({ type: 'substitute', memberId: me.value!.id })
  if (!error.value) await navigateTo('/')
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <p v-if="offline" role="status" class="mb-3 rounded-sm bg-signal px-3 py-2 font-medium text-ground">
      Keine Verbindung. Ich versuche es weiter.
    </p>
    <p v-if="error" role="alert" class="mb-3 font-medium text-signal">{{ error }}</p>

    <template v-if="failure">
      <h1 class="mt-8 text-3xl font-black">Raum {{ code }}</h1>
      <p class="mt-3">{{ failure }}</p>
      <NuxtLink to="/" class="btn mt-auto grid place-items-center">Zum Start</NuxtLink>
    </template>

    <p v-else-if="!room" class="m-auto text-muted">Raum wird geladen …</p>

    <form v-else-if="!me" class="flex flex-1 flex-col" @submit.prevent="submitName">
      <h1 class="mt-8 text-3xl font-black text-balance">
        {{ room.members[0] ? `${room.members[0].name} lädt dich ein` : `Raum ${code}` }}
      </h1>
      <p v-if="room.members.length" class="mt-2 text-muted">Dabei: {{ room.members.map((m) => m.name).join(', ') }}</p>
      <p v-if="room.game?.status === 'playing'" class="mt-8">Hier läuft schon eine Partie. Sobald der Raum wieder offen ist, kannst du beitreten.</p>
      <template v-else>
        <label for="name" class="mt-8 text-lg font-semibold">Wie heißt du?</label>
        <input id="name" v-model="name" placeholder="Dein Name" :maxlength="NAME_MAX" autocomplete="nickname" class="field mt-3" />
        <button type="submit" class="btn mt-2" :disabled="busy || !name.trim()">Mitspielen</button>
      </template>
    </form>

    <RoomLobby
      v-else-if="!room.game"
      :room="room"
      :my-id="me.id"
      :is-host="isHost"
      @start="send({ type: 'start' })"
      @remove="remove"
      @add-bot="(level) => send({ type: 'addBot', level })"
    />

    <template v-else-if="game.state">
      <ResultView
        v-if="game.state.status === 'finished'"
        :can-restart="isHost"
        home-label="Raum verlassen"
        @restart="send({ type: 'start' })"
        @home="remove(me.id)"
      />
      <template v-else>
        <div v-if="replaced" role="status" class="mb-3 flex items-center justify-between gap-3 rounded-sm bg-panel pl-3">
          <span>Die KI spielt für dich.</span>
          <button type="button" class="h-12 shrink-0 px-3 font-semibold text-signal" @click="send({ type: 'resume' })">
            Selbst spielen
          </button>
        </div>
        <div v-else-if="stalled" role="status" class="mb-3 flex items-center justify-between gap-3 rounded-sm bg-panel pl-3">
          <span>{{ stalled.name }} braucht lange.</span>
          <button
            type="button"
            class="h-12 shrink-0 px-3 font-semibold text-signal"
            @click="send({ type: 'substitute', memberId: stalled.id })"
          >
            KI einsetzen
          </button>
        </div>
        <GameView :leave-label="isHost ? 'Für alle beenden' : 'Verlassen'" @leave="leaveGame" />
      </template>
    </template>
  </div>
</template>
