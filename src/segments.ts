import type {JoinSegment} from './types.ts'

/**
 * A fallback joiner that emits a single space only between surviving body content.
 */
export const space = Object.freeze({joiner: ' '}) satisfies JoinSegment

/**
 * A fallback joiner that emits a paragraph break (a blank line) only between surviving body content.
 */
export const pilcrow = Object.freeze({joiner: '\n\n'}) satisfies JoinSegment
