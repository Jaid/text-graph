import type {GenerationResult, IndefiniteArticle, InnerJoiner, JoinSegment, OuterJoiner, Plan, Sample, Segment, TextSegment} from '#src/main.ts'

import {expect, test} from 'bun:test'

import {pilcrow, PlanValidationError, space, validatePlan} from '#src/main.ts'

import {goldenCases, goldenPlan, goldenSelectionCases, goldenSelectionPlan} from './fixtures/golden.ts'
import {createTextGraph, must} from './helpers.ts'

const freezeDeep = <Value>(value: Value): Value => {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value)
    for (const child of Object.values(value)) {
      freezeDeep(child)
    }
  }
  return value
}
test('the instance API generates text and traces provenance', () => {
  const plan: Plan = ['Make ', {
    token: 'a',
    suffix: ' ',
  }, {
    name: 'subject',
    text: 'hourglass',
  }]
  const text: string = createTextGraph(plan, 42).generate()
  const result: GenerationResult = createTextGraph(plan, 42).trace()
  expect(text).toBe('Make an hourglass')
  expect(createTextGraph(plan, 42).generate()).toBe(text)
  expect(result.text).toBe(text)
  expect(result.fragments.map(fragment => fragment.text).join('')).toBe(text)
  expect(result.fragments.find(fragment => fragment.name === 'subject')?.id).toEqual([2])
})
test('public input types accept independently declared readonly arrays', () => {
  const choices: ReadonlyArray<Segment> = Object.freeze([{
    text: 'hour',
    an: undefined,
  }])
  const prefix: OuterJoiner = {
    text: ' ',
    merge: undefined,
  }
  const joiner: InnerJoiner = {
    between: ', ',
    first: undefined,
    last: undefined,
  }
  const sample: Sample = {
    items: choices,
    prefix,
    joiner,
    count: undefined,
    chance: undefined,
  }
  const readonlyPlan: ReadonlyArray<Segment> = Object.freeze([{
    token: 'a',
    suffix: ' ',
  } as const, sample])
  const plan: Plan = readonlyPlan
  expect(createTextGraph(plan, 0).generate()).toBe('an hour')
})
test('standalone semantic types include their shared configuration', () => {
  const opening: TextSegment = {
    name: 'opening',
    text: 'Make',
    suffix: ' ',
    chance: 100,
  }
  const article: IndefiniteArticle = {
    name: 'article',
    token: 'a',
    prefix: ' ',
    suffix: ' ',
    chance: 100,
  }
  const gap: JoinSegment = {
    name: 'gap',
    joiner: ' ',
    chance: 100,
  }
  const subject: Sample = {
    name: 'subject',
    items: ['hourglass'],
    prefix: ' ',
    suffix: '.',
    chance: 100,
  }
  expect(createTextGraph([opening, article, gap, subject], 0).generate()).toBe('Make an hourglass.')
})
test('validation returns the original input without normalizing its properties', () => {
  const plan = [{
    text: 'kept',
    name: undefined,
    prefix: undefined,
    chance: undefined,
  }]
  expect(validatePlan(plan)).toBe(plan)
  for (const key of ['name', 'prefix', 'chance']) {
    expect(Object.hasOwn(must(plan[0]), key)).toBe(true)
  }
})
test('optional undefined values behave exactly like omitted values', () => {
  const omitted = [{
    token: 'a',
    suffix: ' ',
  }, {
    items: [{text: 'hour'}],
    prefix: {text: ' '},
  }, {joiner: ' / '}, {
    items: ['A', 'B'],
    count: 2,
    joiner: {between: '|'},
  }] as const satisfies Plan
  const explicit = [
    {
      token: 'a',
      name: undefined,
      chance: undefined,
      prefix: undefined,
      suffix: ' ',
    },
    {
      name: undefined,
      chance: undefined,
      count: undefined,
      joiner: undefined,
      prefix: {
        text: ' ',
        merge: undefined,
      },
      suffix: undefined,
      items: [{
        text: 'hour',
        an: undefined,
        name: undefined,
        chance: undefined,
        prefix: undefined,
        suffix: undefined,
      }],
    },
    {
      joiner: ' / ',
      name: undefined,
      chance: undefined,
      prefix: undefined,
      suffix: undefined,
    },
    {
      items: ['A', 'B'],
      count: 2,
      joiner: {
        between: '|',
        first: undefined,
        last: undefined,
      },
    },
  ] as const satisfies Plan
  for (const seed of [0, 42, 123]) {
    expect(createTextGraph(explicit, seed).trace()).toEqual(createTextGraph(omitted, seed).trace())
  }
  expect(validatePlan(explicit)).toBe(explicit)
})
test('null remains invalid for optional properties', () => {
  for (const key of ['name', 'chance', 'prefix', 'suffix', 'an']) {
    expect(() => validatePlan([{
      text: 'A',
      [key]: null,
    }])).toThrow(PlanValidationError)
  }
  for (const key of ['count', 'joiner']) {
    expect(() => validatePlan([{
      items: ['A'],
      [key]: null,
    }])).toThrow(PlanValidationError)
  }
  expect(() => validatePlan([{
    text: 'A',
    suffix: {
      text: ' ',
      merge: null,
    },
  }])).toThrow(PlanValidationError)
  for (const key of ['first', 'last']) {
    expect(() => validatePlan([{
      items: ['A'],
      joiner: {
        between: ', ',
        [key]: null,
      },
    }])).toThrow(PlanValidationError)
  }
})
test('sparse arrays are rejected at their missing segment path', () => {
  const plan: Array<unknown> = []
  plan.length = 2
  plan[1] = 'A'
  const items: Array<unknown> = []
  items.length = 2
  items[1] = 'A'
  for (const [value, path] of [[plan, 'plan[0]'], [[{
    items,
    count: 0,
  }], 'plan[0].items[0]']] as const) {
    let caught: unknown
    try {
      validatePlan(value)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(PlanValidationError)
    if (!(caught instanceof PlanValidationError)) {
      throw new Error('Expected a validation error')
    }
    expect(caught.path).toBe(path)
  }
  expect(() => validatePlan([undefined])).toThrow(PlanValidationError)
  expect(() => validatePlan([{
    items: [undefined],
    count: 0,
  }])).toThrow(PlanValidationError)
})
test('validation errors identify the invalid data path and remain TypeErrors', () => {
  let caught: unknown
  try {
    validatePlan([{items: [{
      text: 'A',
      chance: 101,
    }]}])
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(TypeError)
  if (!(caught instanceof PlanValidationError)) {
    throw new Error('Expected a validation error')
  }
  expect(caught.path).toBe('plan[0].items[0].chance')
})
test('deep-frozen shared inputs remain unchanged through validation and generation', () => {
  const shared = {
    name: 'shared',
    text: 'hour',
    suffix: ' ',
  } as const
  const plan = freezeDeep([
    {
      name: 'article',
      token: 'a',
      suffix: ' ',
    },
    {
      name: 'outer',
      items: [shared, shared],
      count: 2,
      joiner: {between: 'and '},
    },
    {
      name: 'gap',
      joiner: ' ',
    },
    {
      name: 'optional',
      chance: 0,
      items: ['hidden'],
    },
    {
      name: 'end',
      text: 'ends',
      prefix: {
        text: ' ',
        merge: true,
      },
    },
  ] as const satisfies Plan)
  const before = structuredClone(plan)
  expect(validatePlan(plan)).toBe(plan)
  const first = createTextGraph(plan, 123).trace()
  expect(first.text).toBe('an hour and hour ends')
  expect(createTextGraph(plan, 123).generate()).toBe(first.text)
  expect(createTextGraph(plan, 123).trace()).toEqual(first)
  expect(plan).toEqual(before)
  expect(plan[1].items[0]).toBe(plan[1].items[1])
})
test('the exported joiners are frozen fallback joiners that plans can share', () => {
  for (const [joiner, separator] of [[space, ' '], [pilcrow, '\n\n']] as const) {
    expect(Object.isFrozen(joiner)).toBe(true)
    const plan = [joiner, 'Hello', joiner, [null, 'big'], joiner, 'world', joiner] as const satisfies Plan
    expect(validatePlan(plan)).toBe(plan)
    const outputs = new Set(Array.from({length: 50}, (_, seed) => createTextGraph(plan, seed).generate()))
    expect(outputs).toEqual(new Set([['Hello', 'world'].join(separator), ['Hello', 'big', 'world'].join(separator)]))
  }
})
test('recursive cycles are rejected while repeated references are valid', () => {
  const cyclic: {items: Array<unknown>} = {items: []}
  cyclic.items.push(cyclic)
  expect(() => validatePlan([cyclic])).toThrow(/circular|cycle/i)
  const shared = {text: 'A'}
  expect(validatePlan([shared, shared])).toEqual([shared, shared])
})
test('inherited discriminators cannot change the validated semantic kind', () => {
  for (const [key, value] of [['items', ['inherited']], ['sequence', ['inherited']], ['token', 'a'], ['text', 'inherited'], ['joiner', ' ']] as const) {
    const own = key === 'text' ? {items: ['actual']} : {text: 'actual'}
    const segment: unknown = Object.assign(Object.create({[key]: value}), own)
    expect(() => validatePlan([segment])).toThrow(PlanValidationError)
  }
})
test('seeds keep reproducing the golden fixture', () => {
  for (const fixture of goldenCases) {
    const result = createTextGraph(goldenPlan, fixture.seed).trace()
    expect(createTextGraph(goldenPlan, fixture.seed).generate()).toBe(fixture.text)
    expect(result.text).toBe(fixture.text)
    const style = result.selections.find(selection => selection.name === 'style')
    expect(style?.items).toEqual(fixture.style)
    expect(style?.skipReason === 'chance').toBe(fixture.skipped)
  }
  for (const [seed, text] of goldenSelectionCases) {
    expect(createTextGraph(goldenSelectionPlan, seed).generate()).toBe(text)
  }
})
