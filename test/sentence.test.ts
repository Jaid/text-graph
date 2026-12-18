import type {Plan} from '#src/main.ts'

import {expect, test} from 'bun:test'

import {pilcrow, sentence, space, spaced, validatePlan} from '#src/main.ts'

import {createTextGraph} from './helpers.ts'

const collect = (segments: Plan, seeds = 200) => {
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
  ] as const satisfies Plan
  expect(validatePlan(segments)).toBe(segments)
  expect(collect(segments)).toEqual(new Set(['Paint an owl. Why?', 'Paint an apple. Why?', 'Paint an owl. Now!', 'Paint an apple. Now!']))
})
test('the sentence builders cannot be replaced', () => {
  expect(Object.isFrozen(sentence)).toBe(true)
})
test('spaced separates its segments like a sentence without an end mark', () => {
  expect(spaced('A', 'B')).toEqual({sequence: ['A', space, 'B']})
  expect(sentence('A', 'B')).toEqual({
    ...spaced('A', 'B'),
    suffix: '.',
  })
  expect(collect([spaced('Shape', ['pools', 'cells'], ', ribbons and', 'veins')])).toEqual(new Set(['Shape pools, ribbons and veins', 'Shape cells, ribbons and veins']))
  expect(collect([spaced(sentence('Paint', 'an owl'), [null, 'Hurry.'], sentence.question('Why'))])).toEqual(new Set(['Paint an owl. Why?', 'Paint an owl. Hurry. Why?']))
})
test('no space is added next to joiners or around empty segments', () => {
  expect(spaced('a', pilcrow, 'b')).toEqual({sequence: ['a', pilcrow, 'b']})
  expect(spaced('a', null, '', 'b')).toEqual({sequence: ['a', null, '', space, 'b']})
  expect(collect([spaced('a', 'b', pilcrow, null, [null, 'c'])])).toEqual(new Set(['a b', 'a b\n\nc']))
  expect(createTextGraph([sentence('a ', null, 'b')], 0).generate()).toBe('a b.')
  // A custom sample’s inner joiner doesn’t make it a joiner.
  const sample = {
    items: ['x', 'y'],
    count: 2,
    joiner: ' & ',
  }
  expect(spaced('a', sample)).toEqual({sequence: ['a', space, sample]})
})
