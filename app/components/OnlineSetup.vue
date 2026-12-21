<script setup lang="ts">
import { isRoomCode, NAME_MAX, normalizeCode } from '#shared/rooms'

const name = ref(rememberedName())
const code = ref('')
const error = ref('')
const busy = ref(false)
const cleanCode = computed(() => normalizeCode(code.value))

async function create() {
  busy.value = true
  error.value = ''
  try {
    const { room, credentials } = await roomApi.create(name.value)
    rememberName(name.value.trim())
    saveCredentials(room.code, credentials)
    await navigateTo(`/r/${room.code}`)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

function open() {
  if (isRoomCode(cleanCode.value)) return navigateTo(`/r/${cleanCode.value}`)
  error.value = 'Der Code hat 6 Zeichen, zum Beispiel K7MPQ2.'
}
</script>

<template>
  <div class="mt-6 flex flex-1 flex-col">
    <form @submit.prevent="create">
      <label for="name" class="text-lg font-semibold">Neuen Raum öffnen</label>
      <input id="name" v-model="name" placeholder="Dein Name" :maxlength="NAME_MAX" autocomplete="nickname" class="field mt-3" />
      <button type="submit" class="btn mt-2 w-full" :disabled="busy || !name.trim()">Raum öffnen</button>
    </form>

    <form class="mt-10" @submit.prevent="open">
      <label for="code" class="text-lg font-semibold">Code bekommen?</label>
      <div class="mt-3 flex gap-2">
        <input
          id="code"
          v-model="code"
          placeholder="K7MPQ2"
          maxlength="8"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          class="field flex-1 tracking-widest uppercase"
        />
        <button type="submit" class="h-12 rounded-sm border border-ink px-5 font-semibold">Beitreten</button>
      </div>
    </form>
    <p v-if="error" role="alert" class="mt-4 font-medium text-signal">{{ error }}</p>
  </div>
</template>
