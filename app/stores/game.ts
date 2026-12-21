import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { createGame, currentPlayer, isBotTurn, RuleError, type Category, type GameState, type PlayerSetup } from '#shared/engine'
import { LocalTransport } from '~/transport/local'
import type { GameTransport } from '~/transport/types'

const SAVE_KEY = 'paschwerk.game.v1'

function load(): GameState | null {
  try {
    const state = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as GameState | null
    return state?.status === 'playing' ? state : null
  } catch {
    return null
  }
}

function save(state: GameState | null) {
  try {
    if (state?.status === 'playing') localStorage.setItem(SAVE_KEY, JSON.stringify(state))
    else localStorage.removeItem(SAVE_KEY)
  } catch {
    // Ohne Speicher läuft das Spiel trotzdem weiter.
  }
}

export const useGameStore = defineStore('game', () => {
  const state = shallowRef<GameState | null>(null)
  /** Online: eigene Spieler-ID. Lokal: null, weil alle an diesem Gerät spielen. */
  const myId = ref<string | null>(null)
  let transport: GameTransport | null = null

  const active = computed(() => (state.value ? currentPlayer(state.value) : null))
  const canAct = computed(
    () => active.value?.kind === 'human' && (!myId.value || active.value.id === myId.value),
  )
  const botTurn = computed(() => !!state.value && isBotTurn(state.value))

  function connect(next: GameTransport, onlineId: string | null) {
    disconnect()
    transport = next
    myId.value = onlineId
    next.subscribe((value) => {
      state.value = value
      if (!onlineId) save(value)
    })
  }

  /** Trennt die Anzeige, ein lokaler Spielstand bleibt gespeichert. */
  function disconnect() {
    transport?.close()
    transport = null
    state.value = null
    myId.value = null
  }

  function startLocal(players: Omit<PlayerSetup, 'id'>[]) {
    connect(new LocalTransport(createGame(players.map((player, i) => ({ ...player, id: `local-${i}` })))), null)
  }

  function resumeLocal() {
    const saved = load()
    if (saved) connect(new LocalTransport(saved), null)
  }

  function endLocal() {
    disconnect()
    save(null)
  }

  async function send(
    intent: { type: 'ROLL' } | { type: 'TOGGLE_HOLD'; index: number } | { type: 'SCORE'; category: Category },
  ) {
    if (!transport || !active.value || !canAct.value) return
    try {
      await transport.send({ ...intent, playerId: active.value.id })
    } catch (error) {
      // Regelverstoß oder Netzfehler: Der Transport zeigt weiter den gültigen Stand.
      if (!(error instanceof RuleError)) console.warn(error)
    }
  }

  return {
    state,
    active,
    myId,
    canAct,
    botTurn,
    connect,
    disconnect,
    startLocal,
    resumeLocal,
    endLocal,
    skipBot: () => transport?.skipBot?.(),
    roll: () => send({ type: 'ROLL' }),
    toggleHold: (index: number) => send({ type: 'TOGGLE_HOLD', index }),
    score: (category: Category) => send({ type: 'SCORE', category }),
  }
})
