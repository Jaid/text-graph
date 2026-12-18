import type {JoinSegment, Segment, SequenceSegment} from './types.ts'

/**
 * A fallback joiner that emits a single space only between surviving body content.
 */
export const space = Object.freeze({joiner: ' '}) satisfies JoinSegment

/**
 * A fallback joiner that emits a paragraph break (a blank line) only between surviving body content.
 */
export const pilcrow = Object.freeze({joiner: '\n\n'}) satisfies JoinSegment

const attachesToPrevious = /^[\s!),.:;?\]}…]/u
const endsWithWhitespace = /\s$/u
const needsSpace = (previous: Segment | undefined, next: Segment) => !(typeof next === 'string' && attachesToPrevious.test(next)) && !(typeof previous === 'string' && endsWithWhitespace.test(previous))
const makeSentence = (terminal: string) => (...segments: Array<Segment>): SequenceSegment => ({
  sequence: segments.flatMap((segment, index) => (index && needsSpace(segments[index - 1], segment) ? [space, segment] : [segment])),
  suffix: terminal,
})

/**
 * Build a grammatical sentence: a sequence whose segments are separated by `space` and that ends with a period, or with `?` or `!` through `sentence.question` and `sentence.exclamation`.
 * No space is added before a literal string that starts with whitespace or closing punctuation, or after one that ends with whitespace.
 */
export const sentence = Object.freeze(Object.assign(makeSentence('.'), {
  exclamation: makeSentence('!'),
  question: makeSentence('?'),
}))
