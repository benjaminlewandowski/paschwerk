import { botStep, cryptoRng, isBotTurn, reduce, resolveIntent, type GameState, type Intent, type Rng } from '#shared/engine'
import type { GameTransport } from './types'

/** Alle Spieler an einem Gerät, die KI spielt mit kurzer Denkpause. */
export class LocalTransport implements GameTransport {
  private listeners = new Set<(state: GameState) => void>()
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private state: GameState,
    private rng: Rng = cryptoRng,
    private botDelay = 900,
  ) {}

  async send(intent: Intent) {
    this.play([intent])
  }

  private play(intents: Intent[]) {
    this.state = intents.reduce((state, intent) => reduce(state, resolveIntent(state, intent, this.rng)), this.state)
    for (const listener of this.listeners) listener(this.state)
    this.scheduleBot()
  }

  private scheduleBot() {
    clearTimeout(this.timer)
    if (this.listeners.size && isBotTurn(this.state)) {
      this.timer = setTimeout(() => this.play(botStep(this.state)), this.botDelay)
    }
  }

  skipBot() {
    const player = this.state.current
    const round = Object.keys(this.state.players[player]!.card).length
    // Endet nach diesem Zug, auch wenn danach die nächste KI (oder dieselbe) dran ist.
    while (isBotTurn(this.state) && this.state.current === player) {
      if (Object.keys(this.state.players[player]!.card).length !== round) break
      this.play(botStep(this.state))
    }
  }

  subscribe(listener: (state: GameState) => void) {
    this.listeners.add(listener)
    listener(this.state)
    this.scheduleBot()
    return () => void this.listeners.delete(listener)
  }

  close() {
    clearTimeout(this.timer)
    this.listeners.clear()
  }
}
