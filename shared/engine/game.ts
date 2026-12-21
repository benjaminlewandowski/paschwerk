import type { Rng } from './rng'
import { EXTRA_FIVE_BONUS, isExtraFive, scoreFor } from './scoring'
import {
  CATEGORIES,
  RuleError,
  type Action,
  type BotLevel,
  type Dice,
  type GameState,
  type Held,
  type Intent,
  type Player,
  type PlayerSetup,
  type Rules,
} from './types'

export const MAX_ROLLS = 3
export const MAX_PLAYERS = 8
const NONE_HELD: Held = [false, false, false, false, false]

export function createGame(setup: PlayerSetup[], rules: Partial<Rules> = {}): GameState {
  const ids = new Set(setup.map((player) => player.id))
  if (setup.length < 1 || setup.length > MAX_PLAYERS || ids.size !== setup.length) {
    throw new RuleError('INVALID_SETUP')
  }
  return {
    version: 0,
    rules: { extraFives: true, ...rules },
    players: setup.map(({ id, name, kind, level }) => ({
      id,
      name,
      kind,
      ...(kind === 'bot' && { level: level ?? 'medium' }),
      card: {},
      extraFiveBonus: 0,
    })),
    current: 0,
    dice: null,
    held: NONE_HELD,
    rollsUsed: 0,
    status: 'playing',
  }
}

export function currentPlayer(state: GameState): Player {
  return state.players[state.current]!
}

/**
 * Übergibt einen Platz an die KI (level) oder zurück an den Menschen (null).
 * Die Version bleibt gleich, sonst ginge ein gleichzeitiger Zug eines Mitspielers verloren.
 */
export function setBot(state: GameState, playerId: string, level: BotLevel | null): GameState {
  const players = state.players.map((player): Player => {
    if (player.id !== playerId) return player
    const { level: _, ...rest } = player
    return level ? { ...rest, kind: 'bot', level } : { ...rest, kind: 'human' }
  })
  return { ...state, players }
}

function assertTurn(state: GameState, playerId: string) {
  if (state.status === 'finished') throw new RuleError('GAME_FINISHED')
  if (currentPlayer(state).id !== playerId) throw new RuleError('NOT_YOUR_TURN')
}

/** Macht aus einer Absicht eine Aktion. Läuft nur auf dem Host. */
export function resolveIntent(state: GameState, intent: Intent, rng: Rng): Action {
  if (intent.type !== 'ROLL') return intent
  const values = state.held.map((held, i) => (held && state.dice ? state.dice[i]! : rng()))
  return { type: 'ROLL', playerId: intent.playerId, values: values as unknown as Dice }
}

/** Reine Funktion: gleicher Stand + gleiche Aktion = gleiches Ergebnis. */
export function reduce(state: GameState, action: Action): GameState {
  assertTurn(state, action.playerId)
  const version = state.version + 1

  switch (action.type) {
    case 'ROLL': {
      if (state.rollsUsed >= MAX_ROLLS) throw new RuleError('NO_ROLLS_LEFT')
      if (state.held.every(Boolean)) throw new RuleError('ALL_DICE_HELD')
      const valid =
        action.values.length === 5 &&
        action.values.every((v) => Number.isInteger(v) && v >= 1 && v <= 6) &&
        state.held.every((held, i) => !held || action.values[i] === state.dice?.[i])
      if (!valid) throw new RuleError('INVALID_DICE')
      return { ...state, version, dice: action.values, rollsUsed: state.rollsUsed + 1 }
    }

    case 'TOGGLE_HOLD': {
      if (!state.dice) throw new RuleError('ROLL_FIRST')
      if (state.rollsUsed >= MAX_ROLLS) throw new RuleError('NO_ROLLS_LEFT')
      if (!Number.isInteger(action.index) || action.index < 0 || action.index > 4) {
        throw new RuleError('INVALID_INDEX')
      }
      const held = state.held.map((h, i) => (i === action.index ? !h : h)) as unknown as Held
      return { ...state, version, held }
    }

    case 'SCORE': {
      const { dice } = state
      if (!dice) throw new RuleError('ROLL_FIRST')
      if (!CATEGORIES.includes(action.category)) throw new RuleError('INVALID_CATEGORY')
      const player = currentPlayer(state)
      if (player.card[action.category] !== undefined) throw new RuleError('CATEGORY_USED')

      const points = scoreFor(dice, action.category, player, state.rules)
      const updated: Player = {
        ...player,
        card: { ...player.card, [action.category]: points },
        extraFiveBonus:
          player.extraFiveBonus + (isExtraFive(dice, player, state.rules) ? EXTRA_FIVE_BONUS : 0),
      }
      const players = state.players.map((p, i) => (i === state.current ? updated : p))
      const finished = players.every((p) => Object.keys(p.card).length === CATEGORIES.length)
      return {
        ...state,
        version,
        players,
        current: finished ? state.current : (state.current + 1) % players.length,
        dice: null,
        held: NONE_HELD,
        rollsUsed: 0,
        status: finished ? 'finished' : 'playing',
        lastMove: { playerId: player.id, category: action.category, points },
      }
    }
  }
}
