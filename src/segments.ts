import type {JoinSegment} from './types.ts'

/**
 * A fallback joiner that emits a single space only between surviving body content.
 */
export const space = Object.freeze({joiner: ' '}) satisfies JoinSegment
