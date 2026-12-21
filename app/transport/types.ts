import type { GameState, Intent } from '#shared/engine'

/** Gleiche Schnittstelle für lokales Spiel und (später) P2P. */
export interface GameTransport {
  /** Lehnt mit RuleError ab, wenn der Zug nicht erlaubt ist. */
  send(intent: Intent): Promise<void>
  /** Meldet sofort den aktuellen Stand, danach jede Änderung. */
  subscribe(listener: (state: GameState) => void): () => void
  /** Spielt den laufenden KI-Zug sofort zu Ende. Nur lokal. */
  skipBot?(): void
  close(): void
}
