import type {SampleMethod, Seed, SegmentId} from './types.ts'
import type {EasingName} from 'stable-random'

import StableRandom from 'stable-random'

/**
 * A count range with both ends resolved.
 */
export interface CountBounds {
  readonly easing?: EasingName | undefined
  readonly max: number
  readonly min: number
}

/**
 * How a sample selects its items, as validated.
 */
export interface Selection {
  readonly available: number
  readonly count: number
  readonly easing?: EasingName | undefined
  readonly method: SampleMethod
  readonly weights?: ReadonlyArray<number> | undefined
}

/**
 * The decisions of one run, each keyed by the ID of the segment that makes it.
 */
export interface Decisions {
  /**
   * How many items a sample with a count range selects.
   */
  count: (id: SegmentId, bounds: CountBounds) => number
  /**
   * Whether a segment with a chance between 0 and 100 is included.
   */
  includes: (id: SegmentId, chance: number) => boolean
  /**
   * The positions of the items a sample selects, in the order it emits them.
   */
  select: (id: SegmentId, selection: Selection) => Array<number>
}

const positions = (length: number) => Array.from({length}, (_, index) => index)
/**
 * The decisions of a `null` seed, which takes the first branch of every decision: a chance includes its segment, a count takes its minimum and a sample takes its first items, leaving out those of weight 0.
 */
const firstBranches: Decisions = {
  count: (_id, {min}) => min,
  includes: (_id, chance) => chance > 0,
  select: (_id, {available, count, weights}) => (weights ? positions(available).filter(index => weights[index]! > 0).slice(0, count) : positions(count)),
}
/**
 * The decisions of a run with a validated seed.
 */
export function makeDecisions(seed: Seed): Decisions {
  return seed === null ? firstBranches : rollDecisions(seed)
}

/**
 * Decisions rolled by stable-random from the seed and a chain of the segment’s ID and what it decides, so that no decision depends on another.
 * Shuffles and picks draw their items one after another, so a larger count adds items without replacing any.
 */
function rollDecisions(seed: number | string): Decisions {
  const random = new StableRandom({seed})
  return {
    count: (id, {min, max, easing}) => random.makeChild([...id, 'count']).rollInteger(min, max, {easing}),
    includes: (id, chance) => random.makeChild([...id, 'chance']).chance(chance),
    select: (id, {available, count, method, weights, easing}) => {
      const items = random.makeChild([...id, 'items'])
      if (method === 'slice') {
        return items.slice(positions(available), count, {easing})
      }
      const options = {
        weights,
        easing,
      }
      return method === 'pick' ? items.pick(positions(available), count, options) : items.shuffle(positions(available), count, options)
    },
  }
}
