import type { BotLevel, Category, GameState } from './engine'

export interface RoomMember {
  id: string
  name: string
  /** Gesetzt, wenn der Platz von Anfang an der KI gehört. */
  bot?: BotLevel
}

/** Öffentliche Sicht auf einen Raum. Enthält nie Tokens. */
export interface RoomView {
  code: string
  /** Steigt mit jeder Änderung am Raum. */
  rev: number
  hostId: string
  members: RoomMember[]
  game: GameState | null
}

export interface Credentials {
  playerId: string
  token: string
}

/** Die Spieler-ID fehlt absichtlich: Der Server leitet sie aus dem Token ab. */
export type RoomIntent = (
  | { type: 'ROLL' }
  | { type: 'TOGGLE_HOLD'; index: number }
  | { type: 'SCORE'; category: Category }
  /** Nächster Schritt der KI. Den Zug selbst wählt der Server. */
  | { type: 'BOT' }
) & {
  /** Stand, auf den sich der Zug bezieht. Verhindert doppelte Würfe. */
  version: number
}

export type RoomAction =
  | { type: 'start' }
  | { type: 'abort' }
  | { type: 'remove'; memberId: string }
  | { type: 'addBot'; level: BotLevel }
  /** KI spielt für einen Menschen weiter. */
  | { type: 'substitute'; memberId: string }
  /** Eigenen Platz von der KI zurückholen. */
  | { type: 'resume' }

/** So lange muss nichts passiert sein, bevor Mitspieler die KI einsetzen dürfen. Der Gastgeber darf sofort. */
export const STALLED_MS = 60_000

const BOT_NAMES = ['Amboss', 'Hobel', 'Zange', 'Feile', 'Meißel', 'Bolzen', 'Winkel', 'Zwinge']
export const freeBotName = (taken: string[]) => BOT_NAMES.find((name) => !taken.includes(name)) ?? 'Reserve'

export const NAME_MAX = 16
export const CODE_LENGTH = 6
/** Ohne 0/O, 1/I/L, damit man Codes vorlesen kann. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export const normalizeCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const isRoomCode = (value: string) =>
  value.length === CODE_LENGTH && [...value].every((char) => CODE_ALPHABET.includes(char))
