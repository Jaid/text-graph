import type {Plan, TextGraphInput, TextGraphOptions} from '#src/main.ts'

import {expect, spyOn, test} from 'bun:test'

import TextGraph, {PlanValidationError, space} from '#src/main.ts'

import {goldenPlan} from './fixtures/golden.ts'

const plan = [
  'The ',
  ['sky', 'dog', 'cat'],
  ' is ',
  ['blue', 'green', 'red'],
  '.',
] as const satisfies Plan
test('the minimal example constructs a reusable TextGraph without options', () => {
  const textGraph = new TextGraph(plan)
  expect(textGraph.generate()).toMatch(/^The (cat|dog|sky) is (blue|green|red)\.$/)
  expect(textGraph.seed).toBeUndefined()
  expect(textGraph.plan).toBe(plan)
})
test('constructor seed shorthands and options objects produce identical traces', () => {
  for (const seed of [0, 1, 42, 4_294_967_295, '', 'gallery', '🎨 漢字', '42']) {
    const options: TextGraphOptions = {seed}
    const input: TextGraphInput = seed
    const shorthand = new TextGraph(goldenPlan, input)
    const expanded = new TextGraph(goldenPlan, options)
    expect(shorthand.trace()).toEqual(expanded.trace())
    expect(shorthand.generate()).toBe(expanded.generate())
    expect(shorthand.seed).toBe(seed)
    expect(shorthand.trace().seed).toBe(seed)
  }
})
test('each seeded run restarts the random stream instead of advancing the instance', () => {
  const textGraph = new TextGraph(goldenPlan, 'gallery')
  const expected = textGraph.trace()
  for (let index = 0; index < 10; index++) {
    expect(textGraph.generate()).toBe(expected.text)
    expect(textGraph.trace()).toEqual(expected)
  }
})
test('generate and trace share one generation algorithm for every seed form', () => {
  const textGraph = new TextGraph(goldenPlan, 'default')
  for (const seed of [0, 42, '', 'override', '🎨', 4_294_967_295]) {
    const result = textGraph.trace(seed)
    expect(textGraph.generate(seed)).toBe(result.text)
    expect(result.fragments.map(fragment => fragment.text).join('')).toBe(result.text)
    expect(result.seed).toBe(seed)
  }
})
test('per-call overrides never change the instance default', () => {
  const textGraph = new TextGraph(goldenPlan, {seed: 'default'})
  const original = textGraph.trace()
  for (const seed of [0, '', 12, 'override']) {
    const independentlySeeded = new TextGraph(goldenPlan, seed)
    expect(textGraph.generate(seed)).toBe(independentlySeeded.generate())
    expect(textGraph.trace(seed)).toEqual(independentlySeeded.trace())
    expect(textGraph.seed).toBe('default')
    expect(textGraph.trace()).toEqual(original)
  }
})
test('undefined method arguments use the default, including zero and empty-string defaults', () => {
  for (const seed of [0, '']) {
    const textGraph = new TextGraph(goldenPlan, seed)
    expect(textGraph.generate(undefined)).toBe(textGraph.generate())
    expect(textGraph.trace(undefined)).toEqual(textGraph.trace())
    expect(textGraph.trace(undefined).seed).toBe(seed)
  }
})
test('unseeded runs draw a fresh seed once per call and can be replayed', () => {
  const random = spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.5).mockReturnValueOnce(0.25)
  try {
    const textGraph = new TextGraph(goldenPlan)
    expect(random).not.toHaveBeenCalled()
    const first = textGraph.trace()
    const second = textGraph.trace()
    expect(first.seed).toBe(0)
    expect(second.seed).toBe(2_147_483_648)
    expect(random).toHaveBeenCalledTimes(2)
    expect(textGraph.trace(first.seed)).toEqual(first)
    expect(textGraph.generate(second.seed)).toBe(second.text)
    expect(random).toHaveBeenCalledTimes(2)
    const expected = new TextGraph(goldenPlan, 1_073_741_824)
    expect(textGraph.generate()).toBe(expected.generate())
    expect(random).toHaveBeenCalledTimes(3)
    expect(textGraph.seed).toBeUndefined()
  } finally {
    random.mockRestore()
  }
})
test('seeded construction and seeded runs never call Math.random', () => {
  const random = spyOn(Math, 'random').mockImplementation(() => {
    throw new Error('Unexpected ambient randomness')
  })
  try {
    for (const seed of [0, 42, '', 'gallery']) {
      const textGraph = new TextGraph(goldenPlan, seed)
      const result = textGraph.trace()
      expect(textGraph.generate()).toBe(result.text)
      expect(textGraph.generate('override')).toBe(textGraph.trace('override').text)
    }
    const unseeded = new TextGraph(goldenPlan)
    expect(unseeded.generate(0)).toBe(unseeded.trace(0).text)
    expect(random).not.toHaveBeenCalled()
  } finally {
    random.mockRestore()
  }
})
test('constructor options are read once and are never mutated', () => {
  const options = {seed: 'original'}
  const textGraph = new TextGraph(goldenPlan, options)
  const original = textGraph.trace()
  options.seed = 'edited'
  expect(textGraph.seed).toBe('original')
  expect(textGraph.trace()).toEqual(original)
  textGraph.generate('temporary')
  expect(options).toEqual({seed: 'edited'})
  const frozen = new TextGraph(goldenPlan, Object.freeze({seed: 'original'}))
  expect(frozen.trace()).toEqual(original)
})
test('trace results are fresh objects and mutating one cannot affect subsequent runs', () => {
  const textGraph = new TextGraph(goldenPlan, 42)
  const first = textGraph.trace()
  const expected = structuredClone(first)
  const second = textGraph.trace()
  expect(first).not.toBe(second)
  expect(first.fragments).not.toBe(second.fragments)
  expect(first.selections).not.toBe(second.selections)
  Object.assign(first, {text: 'mutated'})
  Object.assign(first.fragments[0]!, {text: 'changed'})
  expect(textGraph.trace()).toEqual(expected)
  expect(textGraph.generate()).toBe(expected.text)
})
test('instances do not share random state', () => {
  const first = new TextGraph(goldenPlan, 'shared')
  const second = new TextGraph(goldenPlan, {seed: 'shared'})
  const original = first.trace()
  second.generate('different')
  first.trace(0)
  expect(first.trace()).toEqual(original)
  expect(second.trace()).toEqual(original)
})
test('strings are case-sensitive exact seeds rather than coerced numbers', () => {
  const choices = Array.from({length: 32}, (_, index) => String(index))
  const textGraph = new TextGraph([{
    items: choices,
    count: 8,
  }])
  const seeds = [42, '42', '', ' ', 'gallery', 'Gallery', 'é', 'e\u{301}', '🎨'] as const
  const outputs = new Set(seeds.map(seed => textGraph.generate(seed)))
  expect(outputs.size).toBe(seeds.length)
  for (const seed of seeds) {
    const independent = new TextGraph(textGraph.plan, seed)
    expect(independent.trace()).toEqual(textGraph.trace(seed))
  }
})
test('invalid numeric seeds fail at construction and on both methods', () => {
  const textGraph = new TextGraph(plan, 42)
  const original = textGraph.trace()
  for (const seed of [-1, 0.5, NaN, Infinity, -Infinity, 4_294_967_296]) {
    expect(() => new TextGraph(plan, seed)).toThrow(RangeError)
    expect(() => new TextGraph(plan, {seed})).toThrow(RangeError)
    expect(() => textGraph.generate(seed)).toThrow(RangeError)
    expect(() => textGraph.trace(seed)).toThrow(RangeError)
    expect(textGraph.trace()).toEqual(original)
  }
})
test('invalid constructor configuration and non-seed overrides fail without fallback', () => {
  const textGraph = new TextGraph(plan, 42)
  for (const invalid of [false, [], {}, {seed: undefined}, {seed: {}}, {seed: true}]) {
    expect(() => {
      // @ts-expect-error TS2345 Invalid JavaScript caller input is deliberately tested.
      new TextGraph(plan, invalid)
    }).toThrow(TypeError)
  }
  for (const invalid of [false, [], {seed: 0}]) {
    expect(() => {
      // @ts-expect-error TS2345 Method overrides accept seeds, not options objects.
      textGraph.generate(invalid)
    }).toThrow(TypeError)
    expect(() => {
      // @ts-expect-error TS2345 Method overrides accept seeds, not options objects.
      textGraph.trace(invalid)
    }).toThrow(TypeError)
  }
  expect(textGraph.seed).toBe(42)
})
test('a null seed takes the first branch of every decision', () => {
  const firstBranches = [
    ['red', 'blue'],
    space,
    {
      items: ['a', 'b', 'c'],
      count: {
        min: 2,
        max: 3,
      },
    },
    space,
    {
      text: 'rarely',
      chance: 1,
    },
    space,
    {
      text: 'never',
      chance: 0,
    },
    space,
    [null, 'x'],
  ] as const satisfies Plan
  const random = spyOn(Math, 'random')
  try {
    const textGraph = new TextGraph(firstBranches, null)
    const result = textGraph.trace()
    expect(textGraph.seed).toBeNull()
    expect(result.seed).toBeNull()
    expect(result.text).toBe('red a and b rarely')
    // A call-specific null overrides the instance seed, also for an unseeded instance.
    const seeded = new TextGraph(firstBranches, {seed: 42})
    const unseeded = new TextGraph(firstBranches)
    expect(seeded.trace(null)).toEqual(result)
    expect(unseeded.generate(null)).toBe(result.text)
    expect(random).not.toHaveBeenCalled()
  } finally {
    random.mockRestore()
  }
})
test('plan validation runs at construction and detects invalid edits before generation', () => {
  const mutable: Array<Plan[number]> = ['valid']
  const textGraph = new TextGraph(mutable, 0)
  expect(textGraph.generate()).toBe('valid')
  mutable[0] = {
    text: 'invalid',
    chance: 101,
  }
  expect(() => textGraph.generate()).toThrow(PlanValidationError)
  expect(() => textGraph.trace()).toThrow(PlanValidationError)
  expect(() => new TextGraph(mutable)).toThrow(PlanValidationError)
})
test('all-null and empty plans remain traceable with string seeds', () => {
  for (const source of [[], [null], [[null]], [{
    items: [null, null],
    count: 2,
  }]] as const) {
    const textGraph = new TextGraph(source, '')
    expect(textGraph.generate()).toBe('')
    expect(textGraph.trace().seed).toBe('')
    expect(textGraph.trace().fragments).toEqual([])
  }
})
test('string seeds have a stable UTF-16 mapping, including empty strings and surrogates', () => {
  const textGraph = new TextGraph(goldenPlan)
  const cases = [
    ['', 2_166_136_261],
    ['hello', 1_335_831_723],
    ['gallery', 2_060_279_869],
    ['42', 2_279_835_011],
    ['🎨', 1_227_783_593],
    ['漢字', 1_026_738_934],
    ['\u{D800}', 75_617_567],
  ] as const
  for (const [seed, numericState] of cases) {
    expect(textGraph.trace(seed)).toEqual({
      ...textGraph.trace(numericState),
      seed,
    })
  }
})
