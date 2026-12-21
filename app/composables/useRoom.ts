import { isBotTurn } from '#shared/engine'
import { STALLED_MS, type RoomAction, type RoomView } from '#shared/rooms'
import { RoomTransport } from '~/transport/room'

/** Verbindet eine Raum-Seite mit dem Server: Polling, dazu Realtime, wenn Supabase eingerichtet ist. */
export function useRoom(code: string) {
  const game = useGameStore()
  const room = shallowRef<RoomView | null>(null)
  const credentials = shallowRef(loadCredentials(code))
  const failure = ref('')
  const offline = ref(false)

  const me = computed(() => room.value?.members.find((m) => m.id === credentials.value?.playerId) ?? null)
  const isHost = computed(() => !!me.value && me.value.id === room.value?.hostId)

  const transport = new RoomTransport(
    {
      fetch: async (rev) => (await roomApi.get(code, rev)).room,
      play: async (intent) => (await roomApi.play(code, credentials.value?.token ?? '', intent)).room,
    },
    (value) => (room.value = value),
  )

  let connectedAs: string | null = null
  watch(
    () => (room.value?.game && me.value ? me.value.id : null),
    (id) => {
      if (id === connectedAs) return
      connectedAs = id
      // Nur die Anzeige trennen, der Raum selbst läuft weiter.
      if (id) game.connect({ ...bound, close: () => stopGame?.() }, id)
      else game.disconnect()
    },
  )
  let stopGame: (() => void) | undefined
  const bound = {
    send: transport.send.bind(transport),
    subscribe: (listener: Parameters<typeof transport.subscribe>[0]) => (stopGame = transport.subscribe(listener)),
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let realtime = false

  // KI-Züge: Der Gastgeber gibt den Takt vor. Ist er weg, springt das nächste Gerät ein.
  let botTimer: ReturnType<typeof setTimeout> | undefined
  function driveBot() {
    clearTimeout(botTimer)
    if (stopped || document.hidden || !me.value || !room.value?.game || !isBotTurn(room.value.game)) return
    const humans = room.value.members.filter((m) => !m.bot)
    const wait = isHost.value ? 0 : 2000 + humans.findIndex((m) => m.id === me.value!.id) * 700
    botTimer = setTimeout(async () => {
      await transport.stepBot()
      driveBot()
    }, 900 + wait)
  }

  /** Wer gerade alle warten lässt, sobald hier jemand die KI einsetzen darf. */
  const stalled = shallowRef<{ id: string; name: string } | null>(null)
  let stalledTimer: ReturnType<typeof setTimeout> | undefined
  function watchStalled() {
    clearTimeout(stalledTimer)
    stalled.value = null
    const current = room.value?.game?.status === 'playing' ? room.value.game.players[room.value.game.current] : null
    if (!current || !me.value || current.kind === 'bot' || current.id === me.value.id) return
    stalledTimer = setTimeout(() => (stalled.value = current), isHost.value ? 20_000 : STALLED_MS + 2000)
  }

  watch([room, me], () => {
    driveBot()
    watchStalled()
  })

  async function refresh() {
    try {
      await transport.refresh()
      offline.value = false
      failure.value = ''
    } catch (error) {
      if (errorCode(error)) failure.value = errorMessage(error)
      else offline.value = true
    }
  }

  async function loop() {
    clearTimeout(timer)
    if (stopped || document.hidden) return
    await refresh()
    clearTimeout(timer)
    if (!stopped && !failure.value) timer = setTimeout(loop, realtime && !offline.value ? 10_000 : 1500)
  }

  let closeRealtime = () => {}
  async function listen() {
    const { supabaseUrl, supabasePublishableKey } = useRuntimeConfig().public
    if (!supabaseUrl || !supabasePublishableKey) return
    const { createClient } = await import('@supabase/supabase-js')
    if (stopped) return
    const client = createClient(supabaseUrl, supabasePublishableKey, { auth: { persistSession: false } })
    client
      .channel(`room:${code}`)
      .on('broadcast', { event: 'update' }, ({ payload }) => {
        if (payload?.rev !== room.value?.rev) void loop()
      })
      .subscribe((status) => (realtime = status === 'SUBSCRIBED'))
    closeRealtime = () => void client.removeAllChannels()
  }

  function wake() {
    void loop()
    driveBot()
  }

  onMounted(() => {
    void loop()
    void listen().catch(() => {})
    document.addEventListener('visibilitychange', wake)
  })
  onBeforeUnmount(() => {
    stopped = true
    clearTimeout(timer)
    clearTimeout(botTimer)
    clearTimeout(stalledTimer)
    document.removeEventListener('visibilitychange', wake)
    closeRealtime()
    transport.close()
    game.disconnect()
  })

  async function join(name: string) {
    const result = await roomApi.join(code, name)
    saveCredentials(code, result.credentials)
    credentials.value = result.credentials
    transport.apply(result.room)
  }

  async function act(action: RoomAction) {
    if (!credentials.value) return
    transport.apply((await roomApi.act(code, credentials.value.token, action)).room)
  }

  return { room, me, isHost, failure, offline, stalled, join, act }
}
