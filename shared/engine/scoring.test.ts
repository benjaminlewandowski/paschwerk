import { describe, expect, it } from 'vitest'
import { ranking, scoreDice, scoreFor, totals, type Category, type Dice, type Player, type Scorecard } from '.'

const player = (card: Scorecard = {}, extraFiveBonus = 0, id = 'a'): Player => ({
  id,
  name: id,
  kind: 'human',
  card,
  extraFiveBonus,
})

describe('scoreDice', () => {
  it.each<[Dice, Category, number]>([
    [[1, 1, 3, 4, 1], 'ones', 3],
    [[2, 3, 4, 5, 6], 'ones', 0],
    [[6, 6, 6, 6, 1], 'sixes', 24],
    [[3, 3, 3, 4, 5], 'threeKind', 18],
    [[3, 3, 4, 4, 5], 'threeKind', 0],
    [[2, 2, 2, 2, 6], 'fourKind', 14],
    [[2, 2, 2, 6, 6], 'fourKind', 0],
    [[5, 5, 5, 5, 5], 'fourKind', 25],
    [[2, 2, 3, 3, 3], 'fullHouse', 25],
    [[2, 2, 3, 3, 4], 'fullHouse', 0],
    [[4, 4, 4, 4, 4], 'fullHouse', 0],
    [[3, 4, 5, 6, 3], 'smallStraight', 30],
    [[1, 2, 3, 4, 6], 'smallStraight', 30],
    [[1, 2, 3, 4, 5], 'smallStraight', 30],
    [[1, 2, 3, 5, 6], 'smallStraight', 0],
    [[5, 3, 2, 4, 6], 'largeStraight', 40],
    [[1, 2, 3, 4, 6], 'largeStraight', 0],
    [[1, 1, 1, 1, 1], 'fiveKind', 50],
    [[1, 1, 1, 1, 2], 'fiveKind', 0],
    [[1, 2, 3, 4, 6], 'chance', 16],
  ])('%j in %s ergibt %i', (dice, category, points) => {
    expect(scoreDice(dice, category)).toBe(points)
  })
})

describe('Joker für weitere Fünferpasche', () => {
  const fours: Dice = [4, 4, 4, 4, 4]
  const on = { extraFives: true }

  it('gilt, wenn Fünferpasch mit 50 und das passende Zahlenfeld belegt sind', () => {
    const p = player({ fiveKind: 50, fours: 12 })
    expect(scoreFor(fours, 'fullHouse', p, on)).toBe(25)
    expect(scoreFor(fours, 'smallStraight', p, on)).toBe(30)
    expect(scoreFor(fours, 'largeStraight', p, on)).toBe(40)
  })

  it.each<[string, Scorecard, boolean]>([
    ['Zahlenfeld noch frei', { fiveKind: 50 }, true],
    ['Fünferpasch gestrichen', { fiveKind: 0, fours: 12 }, true],
    ['Regel ausgeschaltet', { fiveKind: 50, fours: 12 }, false],
  ])('gilt nicht: %s', (_, card, extraFives) => {
    expect(scoreFor(fours, 'largeStraight', player(card), { extraFives })).toBe(0)
  })
})

describe('totals', () => {
  it('gibt 35 Bonus genau ab 63 Punkten', () => {
    const card = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15 }
    expect(totals(player({ ...card, sixes: 18 }))).toMatchObject({ upper: 63, upperBonus: 35, total: 98 })
    expect(totals(player({ ...card, ones: 2, sixes: 18 }))).toMatchObject({ upper: 62, upperBonus: 0, total: 62 })
  })

  it('zählt unteren Teil und Zusatzboni mit', () => {
    expect(totals(player({ sixes: 18, chance: 20 }, 100)).total).toBe(138)
  })
})

it('ranking teilt Ränge bei Gleichstand', () => {
  const result = ranking([player({ chance: 10 }, 0, 'a'), player({ chance: 20 }, 0, 'b'), player({ chance: 20 }, 0, 'c')])
  expect(result.map((r) => [r.player.id, r.rank])).toEqual([['b', 1], ['c', 1], ['a', 3]])
})
