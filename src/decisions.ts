import type {Seed, SegmentId} from './types.ts'

import StableRandom from 'stable-random'

/**
 * The decisions of one run, each keyed by the ID of the segment that makes it.
 */
export interface Decisions {
  /**
   * How many items a sample with a count range selects, from `min` to `max`.
   */
  count: (id: SegmentId, min: number, max: number) => number
  /**
   * Whether a segment with a chance between 0 and 100 is included.
   */
  includes: (id: SegmentId, chance: number) => boolean
  /**
   * The positions of the `count` items a sample selects out of `available`, in the order it emits them.
   */
  select: (id: SegmentId, available: number, count: number) => Array<number>
}

const positions = (length: number) => Array.from({length}, (_, index) => index)
/**
 * The decisions of a `null` seed, which takes the first branch of every decision: a chance includes its segment, a count takes its minimum and a sample takes its items in order.
 */
const firstBranches: Decisions = {
  count: (_id, min) => min,
  includes: (_id, chance) => chance > 0,
  select: (_id, _available, count) => positions(count),
}
/**
 * The decisions of a run with a validated seed.
 */
export function makeDecisions(seed: Seed): Decisions {
  return seed === null ? firstBranches : rollDecisions(seed)
}

/**
 * Decisions rolled by stable-random from the seed and a chain of the segment’s ID and what it decides, so that no decision depends on another.
 * A sample shuffles its items once and takes as many as its count says, so a larger count adds items without replacing any.
 */
function rollDecisions(seed: number | string): Decisions {
  const random = new StableRandom({seed})
  return {
    count: (id, min, max) => random.makeChild([...id, 'count']).rollInteger(min, max),
    includes: (id, chance) => random.makeChild([...id, 'chance']).chance(chance),
    select: (id, available, count) => random.makeChild([...id, 'items']).shuffle(positions(available), count),
  }
}
