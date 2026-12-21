import {
  CATEGORIES,
  UPPER,
  type Category,
  type Dice,
  type Player,
  type Rules,
  type UpperCategory,
} from './types'

export const UPPER_BONUS_THRESHOLD = 63
export const UPPER_BONUS = 35
export const FIVE_KIND_POINTS = 50
export const EXTRA_FIVE_BONUS = 50

const FIXED = { fullHouse: 25, smallStraight: 30, largeStraight: 40 } as const

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

function countFaces(dice: Dice): number[] {
  const counts = [0, 0, 0, 0, 0, 0]
  for (const die of dice) counts[die - 1]!++
  return counts
}

function longestRun(counts: number[]): number {
  let best = 0
  let run = 0
  for (const count of counts) {
    run = count > 0 ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

export const isFiveKind = (dice: Dice) => dice.every((die) => die === dice[0])

/** Punkte nach Grundregeln, ohne Joker. Ein Fünferpasch ist kein Full House. */
export function scoreDice(dice: Dice, category: Category): number {
  const upperIndex = UPPER.indexOf(category as UpperCategory)
  if (upperIndex >= 0) {
    const face = upperIndex + 1
    return sum(dice.filter((die) => die === face))
  }
  const counts = countFaces(dice)
  const max = Math.max(...counts)
  switch (category) {
    case 'threeKind':
      return max >= 3 ? sum(dice) : 0
    case 'fourKind':
      return max >= 4 ? sum(dice) : 0
    case 'fullHouse':
      return counts.includes(3) && counts.includes(2) ? FIXED.fullHouse : 0
    case 'smallStraight':
      return longestRun(counts) >= 4 ? FIXED.smallStraight : 0
    case 'largeStraight':
      return longestRun(counts) >= 5 ? FIXED.largeStraight : 0
    case 'fiveKind':
      return max === 5 ? FIVE_KIND_POINTS : 0
    default:
      return sum(dice)
  }
}

export function isExtraFive(dice: Dice, player: Player, rules: Rules): boolean {
  return rules.extraFives && isFiveKind(dice) && player.card.fiveKind === FIVE_KIND_POINTS
}

/** Punkte, die ein Feld für diesen Spieler bringt, inklusive Joker-Regel. */
export function scoreFor(dice: Dice, category: Category, player: Player, rules: Rules): number {
  if (category in FIXED && isExtraFive(dice, player, rules)) {
    const matchingUpper = UPPER[dice[0] - 1]!
    if (player.card[matchingUpper] !== undefined) return FIXED[category as keyof typeof FIXED]
  }
  return scoreDice(dice, category)
}

export interface Totals {
  upper: number
  upperBonus: number
  lower: number
  extraFiveBonus: number
  total: number
}

export function totals(player: Player): Totals {
  let upper = 0
  let lower = 0
  for (const category of CATEGORIES) {
    const points = player.card[category] ?? 0
    if (UPPER.includes(category as UpperCategory)) upper += points
    else lower += points
  }
  const upperBonus = upper >= UPPER_BONUS_THRESHOLD ? UPPER_BONUS : 0
  const { extraFiveBonus } = player
  return { upper, upperBonus, lower, extraFiveBonus, total: upper + upperBonus + lower + extraFiveBonus }
}

export interface Ranked {
  player: Player
  total: number
  rank: number
}

/** Bei Gleichstand teilen sich Spieler den Rang (1, 1, 3). */
export function ranking(players: readonly Player[]): Ranked[] {
  const scored = players.map((player) => ({ player, total: totals(player).total }))
  return scored
    .map((entry) => ({ ...entry, rank: 1 + scored.filter((other) => other.total > entry.total).length }))
    .sort((a, b) => a.rank - b.rank)
}
