import { describe, expect, it } from 'vitest'
import {
  CATEGORIES,
  createGame,
  cryptoRng,
  currentPlayer,
  reduce,
  resolveIntent,
  RuleError,
  totals,
  type Action,
  type Category,
  type Dice,
  type Die,
  type GameState,
  type RuleErrorCode,
} from '.'

const newGame = (count = 2) =>
  createGame(Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}`, kind: 'human' as const })))

const roll = (state: GameState, values: Dice) =>
  reduce(state, { type: 'ROLL', playerId: currentPlayer(state).id, values })
const hold = (state: GameState, index: number) =>
  reduce(state, { type: 'TOGGLE_HOLD', playerId: currentPlayer(state).id, index })
const score = (state: GameState, category: Category) =>
  reduce(state, { type: 'SCORE', playerId: currentPlayer(state).id, category })

function expectRule(code: RuleErrorCode, run: () => unknown) {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(RuleError)
    expect((error as RuleError).code).toBe(code)
    return
  }
  expect.unreachable(`RuleError ${code} erwartet`)
}

const D: Dice = [1, 2, 3, 4, 6]

describe('Zugablauf', () => {
  it('erlaubt drei Würfe und keinen vierten', () => {
    const third = roll(roll(roll(newGame(), D), D), D)
    expect(third.rollsUsed).toBe(3)
    expectRule('NO_ROLLS_LEFT', () => roll(third, D))
    expectRule('NO_ROLLS_LEFT', () => hold(third, 0))
  })

  it('wechselt nach dem Eintragen und setzt den Zug zurück', () => {
    const next = score(hold(roll(newGame(), D), 0), 'chance')
    expect(next).toMatchObject({ current: 1, dice: null, rollsUsed: 0, status: 'playing', version: 3 })
    expect(next.held).toEqual([false, false, false, false, false])
    expect(next.players[0]!.card.chance).toBe(16)
  })

  it('verändert den alten Stand nicht', () => {
    const before = roll(newGame(), D)
    const copy = structuredClone(before)
    score(hold(before, 2), 'ones')
    expect(before).toEqual(copy)
  })

  it('würfelt gehaltene Würfel nicht neu', () => {
    const state = hold(hold(roll(newGame(), D), 1), 4)
    const action = resolveIntent(state, { type: 'ROLL', playerId: 'p0' }, () => 5)
    expect(action).toMatchObject({ values: [5, 2, 5, 5, 6] })
    expect(reduce(state, action).dice).toEqual([5, 2, 5, 5, 6])
  })
})

describe('ungültige Aktionen', () => {
  it('lehnt Aktionen anderer Spieler ab', () => {
    expectRule('NOT_YOUR_TURN', () => reduce(newGame(), { type: 'ROLL', playerId: 'p1', values: D }))
  })
  it('verlangt zuerst einen Wurf', () => {
    expectRule('ROLL_FIRST', () => score(newGame(), 'chance'))
    expectRule('ROLL_FIRST', () => hold(newGame(), 0))
  })
  it('lehnt belegte und unbekannte Felder ab', () => {
    const state = roll(score(roll(newGame(1), D), 'chance'), D)
    expectRule('CATEGORY_USED', () => score(state, 'chance'))
    expectRule('INVALID_CATEGORY', () => score(state, 'toString' as Category))
  })
  it('lehnt manipulierte Würfel ab', () => {
    expectRule('INVALID_DICE', () => roll(newGame(), [7, 1, 1, 1, 1] as unknown as Dice))
    expectRule('INVALID_DICE', () => roll(newGame(), [1, 1] as unknown as Dice))
    expectRule('INVALID_DICE', () => roll(hold(roll(newGame(), D), 0), [6, 6, 6, 6, 6]))
  })
  it('lehnt falschen Index und fünf gehaltene Würfel ab', () => {
    let state = roll(newGame(), D)
    expectRule('INVALID_INDEX', () => hold(state, 5))
    for (let i = 0; i < 5; i++) state = hold(state, i)
    expectRule('ALL_DICE_HELD', () => roll(state, D))
  })
  it('prüft die Spielerliste', () => {
    expectRule('INVALID_SETUP', () => createGame([]))
    expectRule('INVALID_SETUP', () => newGame(9))
    const twin = { id: 'x', name: 'X', kind: 'human' as const }
    expectRule('INVALID_SETUP', () => createGame([twin, twin]))
  })
})

it('gibt +50 für jeden weiteren Fünferpasch, aber nicht für den ersten', () => {
  const fives: Dice = [5, 5, 5, 5, 5]
  let state = score(roll(newGame(1), fives), 'fiveKind')
  expect(state.players[0]!.extraFiveBonus).toBe(0)
  state = score(roll(state, fives), 'fives')
  expect(totals(state.players[0]!).total).toBe(50 + 25 + 50)
  state = score(roll(state, fives), 'largeStraight')
  expect(totals(state.players[0]!).total).toBe(50 + 25 + 40 + 100)
})

it('spielt komplette Partien und lässt sie identisch wiederholen', () => {
  for (let run = 0; run < 50; run++) {
    const log: Action[] = []
    let state = newGame(3)
    const act = (action: Action) => {
      log.push(action)
      state = reduce(state, action)
    }
    while (state.status === 'playing') {
      const { id: playerId, card } = currentPlayer(state)
      act(resolveIntent(state, { type: 'ROLL', playerId }, cryptoRng))
      act({ type: 'TOGGLE_HOLD', playerId, index: run % 5 })
      act(resolveIntent(state, { type: 'ROLL', playerId }, cryptoRng))
      act({ type: 'SCORE', playerId, category: CATEGORIES.find((c) => card[c] === undefined)! })
    }
    expect(state.version).toBe(3 * 13 * 4)
    // So bleiben P2P-Clients synchron: über JSON übertragen, gleicher Endstand.
    expect((JSON.parse(JSON.stringify(log)) as Action[]).reduce(reduce, newGame(3))).toEqual(state)
    expectRule('GAME_FINISHED', () => roll(state, D))
  }
})

it('cryptoRng liefert alle Augenzahlen ungefähr gleich oft', () => {
  const counts = new Map<Die, number>()
  for (let i = 0; i < 60_000; i++) {
    const die = cryptoRng()
    counts.set(die, (counts.get(die) ?? 0) + 1)
  }
  expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6])
  for (const count of counts.values()) expect(Math.abs(count - 10_000)).toBeLessThan(700)
})
