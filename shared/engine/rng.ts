import type { Die } from './types'

export type Rng = () => Die

/** Gleichverteilter Würfel. 252 = 42 * 6, höhere Bytes würden 1 bis 4 bevorzugen. */
export const cryptoRng: Rng = () => {
  const buffer = new Uint8Array(1)
  do crypto.getRandomValues(buffer)
  while (buffer[0]! >= 252)
  return ((buffer[0]! % 6) + 1) as Die
}
