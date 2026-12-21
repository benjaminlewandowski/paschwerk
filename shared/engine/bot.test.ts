import { describe, expect, it } from 'vitest'
import {
  BOT_LEVELS,
  botStep,
  createGame,
  isBotTurn,
  reduce,
  resolveIntent,
  setBot,
  totals,
  type BotLevel,
  type Dice,
  type Die,
  type GameState,
  type Scorecard,
} from '.'

/** Fester Zufall (mulberry32), damit die Spielstärke nicht schwankt. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * 6)) as Die
  }
}

const bot = (level: BotLevel) => createGame([{ id: 'b', name: 'B', kind: 'bot', level }])

function step(state: GameState, rng: () => Die) {
  return botStep(state).reduce((s, intent) => reduce(s, resolveIntent(s, intent, rng)), state)
}

function average(level: BotLevel, games: number) {
  const rng = seeded(1)
  let sum = 0
  for (let i = 0; i < games; i++) {
    let state = bot(level)
    let steps = 0
    while (state.status === 'playing') {
      state = step(state, rng)
      expect(++steps).toBeLessThanOrEqual(13 * 6)
    }
    sum += totals(state.players[0]!).total
  }
  return sum / games
}

it('spielt auf jeder Stufe gültig zu Ende und wird spürbar stärker', () => {
  const [easy, medium, hard] = BOT_LEVELS.map((level) => average(level, 100))
  expect(easy).toBeGreaterThan(120)
  expect(medium).toBeGreaterThan(easy! + 40)
  expect(hard).toBeGreaterThan(medium! + 12)
}, 30_000)

describe('einzelne Entscheidungen', () => {
  const at = (dice: Dice, rollsUsed: number, card: Scorecard = {}): GameState => {
    const state = bot('hard')
    return { ...state, dice, rollsUsed, players: [{ ...state.players[0]!, card }] }
  }

  it('trägt eine große Straße sofort ein', () => {
    expect(botStep(at([2, 3, 4, 5, 6], 1))).toEqual([{ type: 'SCORE', playerId: 'b', category: 'largeStraight' }])
  })
  it('hält vier Gleiche und würfelt den fünften neu', () => {
    const state = at([6, 6, 2, 6, 6], 1)
    expect(botStep(state)).toHaveLength(4)
    const held = step(state, seeded(1))
    expect(held.held).toEqual([true, true, false, true, true])
    expect(botStep(held)).toEqual([{ type: 'ROLL', playerId: 'b' }])
  })
  it('streicht Einser, wenn der Bonus verloren ist', () => {
    const card: Scorecard = { chance: 20, threeKind: 20, twos: 2, threes: 6, fours: 8, fives: 10, sixes: 12 }
    expect(botStep(at([2, 3, 3, 4, 6], 3, card))).toEqual([{ type: 'SCORE', playerId: 'b', category: 'ones' }])
  })
  it('streicht lieber den Viererpasch, wenn nur noch Einser zum Bonus fehlen', () => {
    const card: Scorecard = { chance: 20, threeKind: 20, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 }
    expect(botStep(at([2, 3, 3, 4, 6], 3, card))).toEqual([{ type: 'SCORE', playerId: 'b', category: 'fourKind' }])
  })
})

it('setBot übergibt einen Platz und nimmt ihn zurück', () => {
  const game = createGame([{ id: 'a', name: 'A', kind: 'human' }])
  expect(isBotTurn(game)).toBe(false)
  const replaced = setBot(game, 'a', 'medium')
  expect(isBotTurn(replaced)).toBe(true)
  expect(setBot(replaced, 'a', null)).toEqual(game)
})
