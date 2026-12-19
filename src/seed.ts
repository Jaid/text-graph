import type {Seed} from './types.ts'

/**
 * Validate a seed and return it unchanged: a finite number, a string or `null`.
 */
export function validateSeed(seed: unknown): Seed {
  if (seed === null || typeof seed === 'string') {
    return seed
  }
  if (typeof seed !== 'number') {
    throw new TypeError('Seed must be a number, a string or null.')
  }
  if (!Number.isFinite(seed)) {
    throw new RangeError('Numeric seeds must be finite.')
  }
  return seed
}
