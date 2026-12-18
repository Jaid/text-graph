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
const isEmpty = (segment: Segment) => segment === null || segment === ''
const isJoiner = (segment: Segment): segment is JoinSegment => typeof segment === 'object' && segment !== null && 'joiner' in segment && !('items' in segment)
const needsSpace = (previous: Segment | undefined, next: Segment) => {
  if (previous === undefined || isEmpty(next) || isJoiner(previous) || isJoiner(next)) {
    return false
  }
  return !(typeof next === 'string' && attachesToPrevious.test(next)) && !(typeof previous === 'string' && endsWithWhitespace.test(previous))
}

/**
 * Separate segments with `space`: a sequence like a sentence without an end mark, for words that don’t end a sentence or for a run of sentences.
 * No space is added before a literal string that starts with whitespace or closing punctuation, after one that ends with whitespace, next to a joiner such as `pilcrow` or around `null` and empty strings.
 */
export const spaced = (...segments: Array<Segment>): SequenceSegment => {
  const sequence: Array<Segment> = []
  let previous: Segment | undefined
  for (const segment of segments) {
    if (needsSpace(previous, segment)) {
      sequence.push(space)
    }
    sequence.push(segment)
    if (!isEmpty(segment)) {
      previous = segment
    }
  }
  return {sequence}
}

const makeSentence = (terminal: string) => (...segments: Array<Segment>): SequenceSegment => ({
  ...spaced(...segments),
  suffix: terminal,
})

/**
 * Build a grammatical sentence: segments separated like `spaced()`, ending with a period, or with `?` or `!` through `sentence.question` and `sentence.exclamation`.
 */
export const sentence = Object.freeze(Object.assign(makeSentence('.'), {
  exclamation: makeSentence('!'),
  question: makeSentence('?'),
}))
