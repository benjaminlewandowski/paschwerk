import type { BotLevel, Category } from '#shared/engine'

export const LABELS: Record<Category, string> = {
  ones: 'Einser',
  twos: 'Zweier',
  threes: 'Dreier',
  fours: 'Vierer',
  fives: 'Fünfer',
  sixes: 'Sechser',
  threeKind: 'Dreierpasch',
  fourKind: 'Viererpasch',
  fullHouse: 'Full House',
  smallStraight: 'Kl. Straße',
  largeStraight: 'Gr. Straße',
  fiveKind: 'Fünferpasch',
  chance: 'Chance',
}

export const LEVEL_LABELS: Record<BotLevel, string> = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }
