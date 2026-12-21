import { reduce, type GameState, type Intent } from '#shared/engine'
import type { RoomIntent, RoomView } from '#shared/rooms'
import type { GameTransport } from './types'

export interface RoomApi {
  /** null = seit rev hat sich nichts geändert. */
  fetch(rev: number | undefined): Promise<RoomView | null>
  play(intent: RoomIntent): Promise<RoomView>
}

/** Online-Partie: Der Server würfelt und prüft, hier wird nur gesendet und angezeigt. */
export class RoomTransport implements GameTransport {
  private room: RoomView | null = null
  private listeners = new Set<(state: GameState) => void>()
  private queue: Promise<unknown> = Promise.resolve()
  private pending = 0
  private locked = false
  private loading: Promise<void> | null = null
  private closed = false

  constructor(
    private api: RoomApi,
    private onRoom: (room: RoomView) => void,
  ) {}

  /** Neuen Stand vom Server übernehmen. Ältere Antworten werden ignoriert. */
  apply(room: RoomView, force = false) {
    if (this.closed || (!force && this.room && room.rev <= this.room.rev)) return
    this.show(room)
  }

  private show(room: RoomView) {
    this.room = room
    this.onRoom(room)
    if (room.game) for (const listener of this.listeners) listener(room.game)
  }

  refresh(force = false): Promise<void> {
    this.loading ??= this.api
      .fetch(force ? undefined : this.room?.rev)
      .then((room) => {
        // Während eigene Züge unterwegs sind, wäre dieser Stand schon veraltet.
        if (room && (force || !this.pending)) this.apply(room, force)
      })
      .finally(() => (this.loading = null))
    return this.loading
  }

  async send(intent: Intent) {
    const room = this.room
    if (!room?.game || this.locked) return
    const { playerId: _, ...move } = intent
    const message = { ...move, version: room.game.version } as RoomIntent

    if (intent.type === 'TOGGLE_HOLD') {
      // Sofort anzeigen. reduce() wirft bei ungültigen Zügen, bevor etwas gesendet wird.
      this.show({ ...room, game: reduce(room.game, intent) })
    } else {
      this.locked = true // Doppeltes Tippen soll nicht zweimal würfeln.
    }

    this.pending++
    const job = this.queue.then(() => this.api.play(message))
    this.queue = job.catch(() => {})
    try {
      const result = await job
      if (this.pending === 1) this.apply(result)
    } catch (error) {
      if (this.loading) await this.loading.catch(() => {})
      await this.refresh(true).catch(() => {})
      throw error
    } finally {
      this.pending--
      if (intent.type !== 'TOGGLE_HOLD') this.locked = false
    }
  }

  /** Lässt die KI einen Schritt weiterspielen. War ein anderes Gerät schneller, zählt dessen Schritt. */
  async stepBot() {
    const game = this.room?.game
    if (!game || this.pending) return
    try {
      this.apply(await this.api.play({ type: 'BOT', version: game.version }))
    } catch {
      await this.refresh().catch(() => {})
    }
  }

  subscribe(listener: (state: GameState) => void) {
    this.listeners.add(listener)
    if (this.room?.game) listener(this.room.game)
    return () => void this.listeners.delete(listener)
  }

  close() {
    this.closed = true
    this.listeners.clear()
  }
}
