import { currentPlayer, MAX_ROLLS } from './game'
import { EXTRA_FIVE_BONUS, isExtraFive, scoreFor, UPPER_BONUS } from './scoring'
import {
  CATEGORIES,
  UPPER,
  type Category,
  type Dice,
  type GameState,
  type Intent,
  type Player,
  type Rules,
  type UpperCategory,
} from './types'

/*
 * Die KI kennt nur, was auch Menschen sehen. Mittel und Schwer rechnen den Zug
 * exakt durch: Es gibt nur 462 Kombinationen aus null bis fünf Würfeln. Ihr Wert
 * ergibt sich von hinten: erst alle fertigen Würfe, dann alles, was man halten kann.
 */

/** Würfel als Anzahl je Augenzahl, zur Basis 6 in eine Zahl gepackt. */
const POWERS = [1, 6, 36, 216, 1296, 7776]
const keyOf = (dice: readonly number[]) => dice.reduce((key, die) => key + POWERS[die - 1]!, 0)

function combinations(size: number, from = 1): number[][] {
  if (size === 0) return [[]]
  const result: number[][] = []
  for (let face = from; face <= 6; face++) {
    for (const rest of combinations(size - 1, face)) result.push([face, ...rest])
  }
  return result
}

const ROLLS = combinations(5).map((dice) => ({ dice: dice as unknown as Dice, key: keyOf(dice), keeps: keepsOf(dice) }))
/** Alles, was man halten kann, von vier Würfeln abwärts bis keinem. */
const KEEPS = [4, 3, 2, 1, 0].flatMap((size) => combinations(size).map(keyOf))

function keepsOf(dice: readonly number[]): number[] {
  const keys = new Set<number>()
  for (let mask = 0; mask < 32; mask++) keys.add(keyOf(dice.filter((_, i) => mask & (1 << i))))
  return [...keys]
}

type Values = Float64Array

/** Erwartungswert jeder gehaltenen Kombination, wenn der Rest einmal geworfen wird. */
function valuesOfKeeps(rolls: Values): Values {
  const values = rolls.slice()
  for (const key of KEEPS) {
    let sum = 0
    for (const power of POWERS) sum += values[key + power]!
    values[key] = sum / 6
  }
  return values
}

/** Was ein Feld im Schnitt bringt. So viel gibt man auf, wenn man es belegt. */
const TYPICAL: Record<Category, number> = {
  ones: 2.1,
  twos: 5.3,
  threes: 8.6,
  fours: 12.2,
  fives: 15.7,
  sixes: 19.2,
  threeKind: 21.7,
  fourKind: 13.1,
  fullHouse: 22.6,
  smallStraight: 29.5,
  largeStraight: 32.7,
  fiveKind: 16.9,
  chance: 22,
}

/** Geschätzte Chance auf den oberen Bonus nach Vorsprung auf den 63er-Schnitt. */
function bonusChance(surplus: number, openFaces: number): number {
  if (openFaces === 0) return surplus >= 0 ? 1 : 0
  return 1 / (1 + Math.exp(-(surplus + 1) / (1.5 + 0.28 * openFaces)))
}

function rater(player: Player, rules: Rules, planAhead: boolean) {
  const open = CATEGORIES.filter((category) => player.card[category] === undefined)
  let surplus = 0
  let openFaces = 0
  UPPER.forEach((category, i) => {
    const points = player.card[category]
    if (points === undefined) openFaces += i + 1
    else surplus += points - 3 * (i + 1)
  })
  const chanceNow = bonusChance(surplus, openFaces)

  const rate = (dice: Dice, category: Category): number => {
    const points = scoreFor(dice, category, player, rules)
    if (!planAhead) return points
    const face = UPPER.indexOf(category as UpperCategory) + 1
    const bonus = face ? UPPER_BONUS * (bonusChance(surplus + points - 3 * face, openFaces - face) - chanceNow) : 0
    return points - TYPICAL[category] + bonus
  }

  return (dice: Dice) => {
    let best = { category: open[0]!, value: -Infinity }
    for (const category of open) {
      const value = rate(dice, category)
      if (value > best.value) best = { category, value }
    }
    if (isExtraFive(dice, player, rules)) best.value += EXTRA_FIVE_BONUS
    return best
  }
}

/** Welche Augen gehalten werden sollen, als Schlüssel. */
function bestKeep(state: GameState, planAhead: boolean): number {
  const rate = rater(currentPlayer(state), state.rules, planAhead)
  let rolls: Values = new Float64Array(5 * 7776 + 1)
  for (const { dice, key } of ROLLS) rolls[key] = rate(dice).value

  for (let left = MAX_ROLLS - state.rollsUsed; left > 1; left--) {
    const keeps = valuesOfKeeps(rolls)
    const next = rolls.slice()
    for (const roll of ROLLS) next[roll.key] = Math.max(...roll.keeps.map((key) => keeps[key]!))
    rolls = next
  }

  const keeps = valuesOfKeeps(rolls)
  let best = keyOf(state.dice!)
  // Bei Gleichstand lieber eintragen als weiterwürfeln.
  keeps[best]! += 1e-9
  for (const key of keepsOf(state.dice!)) if (keeps[key]! > keeps[best]!) best = key
  return best
}

/** Reproduzierbarer Zufall aus dem Spielstand, damit eine Entscheidung während des Zugs stabil bleibt. */
function chanceFrom(state: GameState, salt: number): number {
  const filled = Object.keys(currentPlayer(state).card).length
  let hash = 2166136261 ^ salt
  for (const n of [...state.dice!, state.rollsUsed, state.current, filled]) hash = Math.imul(hash ^ n, 16777619)
  hash ^= hash >>> 15
  hash = Math.imul(hash, 2246822507)
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32
}

/** Leicht: sammelt die häufigste Augenzahl und hält manchmal irgendetwas. */
function easyKeep(state: GameState): number {
  const dice = state.dice!
  if (scoreFor(dice, 'fullHouse', currentPlayer(state), state.rules) || scoreFor(dice, 'largeStraight', currentPlayer(state), state.rules)) {
    return keyOf(dice)
  }
  if (chanceFrom(state, 1) < 0.25) return keyOf(dice.filter((_, i) => chanceFrom(state, 10 + i) < 0.4))
  const count = (face: number) => dice.filter((die) => die === face).length
  const favorite = [...dice].sort((a, b) => count(b) - count(a) || b - a)[0]!
  return keyOf(dice.filter((die) => die === favorite))
}

function chooseCategory(state: GameState): Category {
  const player = currentPlayer(state)
  const dice = state.dice!
  if (player.level !== 'easy') return rater(player, state.rules, player.level === 'hard')(dice).category
  const ranked = CATEGORIES.filter((category) => player.card[category] === undefined)
    .map((category) => ({ category, points: scoreFor(dice, category, player, state.rules) }))
    .sort((a, b) => b.points - a.points)
  const slip = chanceFrom(state, 2) < 0.2 ? 1 : 0
  return (ranked[slip] ?? ranked[0]!).category
}

/** Übersetzt gewünschte Augen in konkrete Würfel. Schon gehaltene bleiben möglichst liegen. */
function heldFor(state: GameState, keep: number): boolean[] {
  const wanted = POWERS.map((power) => Math.floor(keep / power) % 6)
  const held = state.held.map(() => false)
  for (const alreadyHeld of [true, false]) {
    state.dice!.forEach((die, i) => {
      if (state.held[i] === alreadyHeld && wanted[die - 1]! > 0) {
        wanted[die - 1]!--
        held[i] = true
      }
    })
  }
  return held
}

/**
 * Nächster sichtbarer Schritt der KI: Würfel halten, würfeln oder eintragen.
 * Nutzt dieselben Absichten wie Menschen und bekommt keine Sonderrechte.
 */
export function botStep(state: GameState): Intent[] {
  const player = currentPlayer(state)
  const playerId = player.id
  if (!state.dice) return [{ type: 'ROLL', playerId }]
  if (state.rollsUsed < MAX_ROLLS) {
    const keep = player.level === 'easy' ? easyKeep(state) : bestKeep(state, player.level === 'hard')
    if (keep !== keyOf(state.dice)) {
      const target = heldFor(state, keep)
      const toggles = target.flatMap((hold, index): Intent[] =>
        hold === state.held[index] ? [] : [{ type: 'TOGGLE_HOLD', playerId, index }],
      )
      return toggles.length ? toggles : [{ type: 'ROLL', playerId }]
    }
  }
  return [{ type: 'SCORE', playerId, category: chooseCategory(state) }]
}

export const isBotTurn = (state: GameState) => state.status === 'playing' && currentPlayer(state).kind === 'bot'
