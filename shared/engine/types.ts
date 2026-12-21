export type Die = 1 | 2 | 3 | 4 | 5 | 6
export type Dice = readonly [Die, Die, Die, Die, Die]
export type Held = readonly [boolean, boolean, boolean, boolean, boolean]

export const UPPER = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'] as const
export const LOWER = [
  'threeKind',
  'fourKind',
  'fullHouse',
  'smallStraight',
  'largeStraight',
  'fiveKind',
  'chance',
] as const
export const CATEGORIES = [...UPPER, ...LOWER] as const

export type UpperCategory = (typeof UPPER)[number]
export type Category = (typeof CATEGORIES)[number]
export type Scorecard = Partial<Record<Category, number>>

export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const
export type BotLevel = (typeof BOT_LEVELS)[number]

export interface PlayerSetup {
  id: string
  name: string
  kind: 'human' | 'bot'
  /** Spielstärke, nur bei kind = "bot". */
  level?: BotLevel
}

export interface Player extends PlayerSetup {
  card: Scorecard
  /** Summe der Boni für weitere Fünferpasche. */
  extraFiveBonus: number
}

export interface Rules {
  /**
   * Weitere Fünferpasche, wenn das Feld schon 50 Punkte hat:
   * +50 Bonus, und der Wurf gilt unten als Joker, sobald das passende
   * Zahlenfeld oben belegt ist.
   */
  extraFives: boolean
}

/** Komplett serialisierbar: genau dieses Objekt geht später an P2P-Clients. */
export interface GameState {
  /** Steigt mit jedem Zug, damit Clients veraltete Stände erkennen. */
  version: number
  rules: Rules
  players: Player[]
  current: number
  /** null = in diesem Zug wurde noch nicht gewürfelt. */
  dice: Dice | null
  held: Held
  rollsUsed: number
  status: 'playing' | 'finished'
  /** Zuletzt eingetragenes Feld, für die Anzeige. */
  lastMove?: { playerId: string; category: Category; points: number }
}

/** Was ein Spieler tun will. Enthält bewusst keine Würfelwerte. */
export type Intent =
  | { type: 'ROLL'; playerId: string }
  | { type: 'TOGGLE_HOLD'; playerId: string; index: number }
  | { type: 'SCORE'; playerId: string; category: Category }

/** Was wirklich passiert ist. Nur der Host erzeugt Würfelwerte. */
export type Action =
  | { type: 'ROLL'; playerId: string; values: Dice }
  | Exclude<Intent, { type: 'ROLL' }>

export type RuleErrorCode =
  | 'INVALID_SETUP'
  | 'GAME_FINISHED'
  | 'NOT_YOUR_TURN'
  | 'NO_ROLLS_LEFT'
  | 'ALL_DICE_HELD'
  | 'ROLL_FIRST'
  | 'INVALID_DICE'
  | 'INVALID_INDEX'
  | 'INVALID_CATEGORY'
  | 'CATEGORY_USED'

export class RuleError extends Error {
  constructor(readonly code: RuleErrorCode) {
    super(code)
    this.name = 'RuleError'
  }
}
