import type {CustomSample, Sentence, SequenceSegment} from '#src/main.ts'

import {expect, test} from 'bun:test'

import {SentenceValidationError, validateSentence} from '#src/main.ts'
import {parseSource} from '#src/parser.ts'

import {createTextGraph} from './helpers.ts'

const collect = (sentence: Sentence, seeds = 400) => {
  const texts = new Set<string>
  for (let seed = 0; seed < seeds; seed++) {
    texts.add(createTextGraph(sentence, seed).generate())
  }
  return texts
}
test('a sequence emits its segments in order, choices included', () => {
  const sentence = [{sequence: ['A', ['b', 'c'], 'D']}] as const satisfies Sentence
  expect(collect(sentence)).toEqual(new Set(['AbD', 'AcD']))
})
test('wrapping segments in a sequence changes no seed’s text', () => {
  const inner = [
    {joiner: ' '},
    {token: 'a'},
    {joiner: ' '},
    {
      text: 'old',
      chance: 40,
    },
    {joiner: ' '},
    {
      items: ['owl', 'apple', 'harbor'],
      count: {
        min: 1,
        max: 2,
      },
      joiner: ' and ',
    },
  ] as const satisfies Sentence
  const flat = ['Paint', ...inner, '.'] as const satisfies Sentence
  const wrapped = ['Paint', {sequence: inner}, '.'] as const satisfies Sentence
  for (let seed = 0; seed < 500; seed++) {
    expect(createTextGraph(wrapped, seed).generate()).toBe(createTextGraph(flat, seed).generate())
  }
})
test('chance includes or leaves out the whole sequence, and affixes only surround a body', () => {
  const sentence = ['A', {
    chance: 50,
    prefix: '; ',
    suffix: '!',
    sequence: [['b', 'c'], ' d'],
  }] as const satisfies Sentence
  expect(collect(sentence)).toEqual(new Set(['A', 'A; b d!', 'A; c d!']))
  const empty = ['A', {
    prefix: '[',
    suffix: ']',
    sequence: [null, [null], {sequence: []}],
  }] as const satisfies Sentence
  expect(collect(empty, 20)).toEqual(new Set(['A']))
})
test('joiners at the edge of a sequence stay inside its affixes, and joiners alone get none', () => {
  const space = {joiner: ' '} as const
  expect(collect([{
    suffix: '!',
    sequence: ['A', space, [null, 'b']],
  }, 'C'])).toEqual(new Set(['A!C', 'A b!C']))
  expect(collect(['X', space, {
    prefix: '(',
    sequence: [[null, 'a'], space, 'B'],
  }])).toEqual(new Set(['X (B', 'X (a B']))
  expect(collect(['A', {
    prefix: '(',
    suffix: ')',
    sequence: [space],
  }, 'B'])).toEqual(new Set(['A B']))
})
test('a sequence can be a sample item, so a choice can be between multi-part phrases', () => {
  const phrases = {items: [{sequence: ['x', ['1', '2']]}, 'z']} as const satisfies CustomSample
  expect(collect([phrases])).toEqual(new Set(['x1', 'x2', 'z']))
})
test('articles and fallback joiners see across sequence boundaries', () => {
  expect(collect([{
    token: 'a',
    suffix: ' ',
  }, {sequence: [['apple', 'pear']]}])).toEqual(new Set(['an apple', 'a pear']))
  const sentence = ['Hello', {sequence: [{joiner: ' '}, [null, 'big'], {joiner: ' '}]}, 'world'] as const satisfies Sentence
  expect(collect(sentence)).toEqual(new Set(['Hello world', 'Hello big world']))
})
test('fragments list the sequence among their ancestors, without a selection of its own', () => {
  const sentence = ['Say ', {
    name: 'phrase',
    sequence: ['hi', ['!', '?']],
  }] as const satisfies Sentence
  const result = createTextGraph(sentence, 3).trace()
  const hi = result.fragments.find(fragment => fragment.text === 'hi')!
  expect(hi.id).toEqual([1, 0])
  expect(hi.ancestors).toEqual([{
    id: [1],
    name: 'phrase',
  }])
  const mark = result.fragments.at(-1)!
  expect(mark.id).toEqual([1, 1, mark.id[2]!])
  expect(mark.ancestors).toEqual([{
    id: [1],
    name: 'phrase',
  }, {id: [1, 1]}])
  expect(result.selections.map(selection => selection.path)).toEqual(['sentence[1].sequence[1]'])
  expect(result.fragments.map(fragment => fragment.text).join('')).toBe(result.text)
})
test('sequences are validated like sentences', () => {
  const fails = (sentence: unknown, path: string, message: RegExp) => {
    let error: unknown
    try {
      validateSentence(sentence)
    } catch (error_) {
      error = error_
    }
    expect(error).toBeInstanceOf(SentenceValidationError)
    expect((error as SentenceValidationError).path).toBe(path)
    expect((error as SentenceValidationError).message).toMatch(message)
  }
  fails([{sequence: 'A'}], 'sentence[0].sequence', /array of segments/)
  fails([{sequence: ['A', {text: 1}]}], 'sentence[0].sequence[1].text', /string/)
  fails([{
    sequence: [],
    count: 1,
  }], 'sentence[0]', /Unknown property “count”/)
  fails([{
    sequence: [],
    items: [],
  }], 'sentence[0]', /Unknown property “sequence”/)
  fails([{sequence: [[1]]}], 'sentence[0].sequence[0][0]', /only strings or null/)
  const cyclic: {sequence: Array<unknown>} = {sequence: []}
  cyclic.sequence.push(cyclic)
  fails([cyclic], 'sentence[0].sequence[0]', /circular/)
  const shared = {sequence: ['x']} as const satisfies SequenceSegment
  expect(() => validateSentence([shared, {sequence: [shared]}])).not.toThrow()
})
test('the parser reads sequences as literal data', () => {
  const sentence = parseSource("const sentence = ['A', {chance: 50, sequence: [' ', ['b', 'c']]}]")
  expect(collect(sentence)).toEqual(new Set(['A', 'A b', 'A c']))
})
