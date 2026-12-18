import type {Sentence} from '#src/main.ts'

import {expect, test} from 'bun:test'

import {sentence, space, validateSentence} from '#src/main.ts'

import {createTextGraph} from './helpers.ts'

const collect = (segments: Sentence, seeds = 200) => {
  const texts = new Set<string>
  for (let seed = 0; seed < seeds; seed++) {
    texts.add(createTextGraph(segments, seed).generate())
  }
  return texts
}
test('a sentence separates its segments with spaces and ends with its mark', () => {
  expect(collect([sentence('Paint', ['an owl', 'a fox'])])).toEqual(new Set(['Paint an owl.', 'Paint a fox.']))
  expect(collect([sentence.question('Is', ['it', 'this'], 'done')])).toEqual(new Set(['Is it done?', 'Is this done?']))
  expect(collect([sentence.exclamation('Wow')])).toEqual(new Set(['Wow!']))
})
test('no space is added next to literal punctuation or whitespace', () => {
  expect(createTextGraph([sentence('a huge', ['sun', 'moon'], '. Add', 'a glow')], 0).generate()).toMatch(/^a huge (moon|sun)\. Add a glow\.$/)
  expect(createTextGraph([sentence('A', ', b', ' c', 'd ', 'e')], 0).generate()).toBe('A, b c d e.')
})
test('empty segments leave no extra spaces, and an empty sentence emits no mark', () => {
  expect(collect([sentence('A', null, [null, 'big'], {items: [null]}, 'B')])).toEqual(new Set(['A B.', 'A big B.']))
  expect(collect(['Start', space, sentence(null, [null, null]), space, 'end'])).toEqual(new Set(['Start end']))
  expect(collect([sentence('Paint', 'an owl', [null, 'at dawn']), space, sentence.question('Why')])).toEqual(new Set(['Paint an owl. Why?', 'Paint an owl at dawn. Why?']))
})
test('sentences compose with joiners, articles and samples', () => {
  const article = {
    token: 'a',
    suffix: ' ',
  } as const
  const segments = [
    sentence('Paint', article, ['owl', 'apple']),
    space,
    {items: [sentence.question('Why'), sentence.exclamation('Now')]},
  ] as const satisfies Sentence
  expect(validateSentence(segments)).toBe(segments)
  expect(collect(segments)).toEqual(new Set(['Paint an owl. Why?', 'Paint an apple. Why?', 'Paint an owl. Now!', 'Paint an apple. Now!']))
})
test('the sentence builders cannot be replaced', () => {
  expect(Object.isFrozen(sentence)).toBe(true)
})
