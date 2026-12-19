import type {CustomSample, Plan, SampleMethod} from '#src/main.ts'

import {expect, test} from 'bun:test'

import {PlanValidationError, validatePlan} from '#src/main.ts'
import {parseSource} from '#src/parser.ts'

import {createTextGraph, must} from './helpers.ts'

const letters = ['a', 'b', 'c', 'd', 'e', 'f']
/** the items a sample selects for each seed, in the order it emits them */
const selections = (sample: CustomSample, seeds = 4000) => Array.from({length: seeds}, (_, seed) => must(createTextGraph([sample], seed).trace().selections[0]).items)
const shareOf = (lists: ReadonlyArray<ReadonlyArray<string>>, matches: (items: ReadonlyArray<string>) => boolean) => lists.filter(matches).length / lists.length
const distinct = (lists: ReadonlyArray<ReadonlyArray<string>>) => new Set(lists.map(items => items.join('')))
/** the counts a sample of the letters selects from 1 to 3 */
const countsOf = (easing: 'cubicIn' | 'cubicOut') => Array.from({length: 4000}, (_, seed) => must(createTextGraph([{
  items: letters,
  count: {
    min: 1,
    max: 3,
    easing,
  },
}], seed).trace().selections[0]).count)
test('weights make items as likely as their share, and a weight of 0 leaves an item out', () => {
  const single = selections({
    items: ['common', 'rare', 'never'],
    weights: [3, 1, 0],
  })
  expect(shareOf(single, items => items[0] === 'common')).toBeCloseTo(0.75, 1)
  expect(shareOf(single, items => items[0] === 'never')).toBe(0)
  const pairs = selections({
    items: ['a', 'b', 'never', 'c'],
    weights: [1, 1, 0, 1],
    count: 2,
  })
  for (const items of pairs) {
    expect(items).toHaveLength(2)
    expect(items).not.toContain('never')
  }
  expect(distinct(pairs)).toEqual(new Set(['ab', 'ba', 'ac', 'ca', 'bc', 'cb']))
})
test('pick selects what a shuffle selects and emits it in plan order', () => {
  const options = {
    items: letters,
    count: 3,
    weights: [1, 2, 3, 1, 2, 3],
  }
  const shuffled = selections(options, 500)
  const picked = selections({
    ...options,
    method: 'pick',
  }, 500)
  for (const [index, items] of picked.entries()) {
    expect(items).toEqual(must(shuffled[index]).toSorted())
  }
  expect(distinct(shuffled).size).toBeGreaterThan(distinct(picked).size)
})
test('slice selects a run of neighboring items', () => {
  const runs = selections({
    items: letters,
    count: 3,
    method: 'slice',
  }, 500)
  expect(distinct(runs)).toEqual(new Set(['abc', 'bcd', 'cde', 'def']))
  const textGraph = createTextGraph([{
    items: letters,
    count: 2,
    method: 'slice',
    joiner: '-',
  }], 3)
  expect(textGraph.generate()).toMatch(/^([a-f])-([a-f])$/)
})
test('easing favors items by their position, and for a slice, where it starts', () => {
  // Cubing the roll gives the first of three items the cube root of a third.
  const first = selections({
    items: ['first', 'second', 'third'],
    easing: 'cubicIn',
  })
  expect(shareOf(first, items => items[0] === 'first')).toBeCloseTo(Math.cbrt(1 / 3), 1)
  const last = selections({
    items: ['first', 'second', 'third'],
    easing: 'cubicOut',
  })
  expect(shareOf(last, items => items[0] === 'third')).toBeCloseTo(Math.cbrt(1 / 3), 1)
  const steps = selections({
    items: ['sketch', 'ink', 'color', 'frame'],
    count: 3,
    easing: 'quartIn',
  })
  expect(shareOf(steps, items => items[0] === 'sketch')).toBeGreaterThan(0.6)
  const runs = selections({
    items: letters,
    count: 2,
    method: 'slice',
    easing: 'expoOut',
  })
  expect(shareOf(runs, items => items.join('') === 'ef')).toBeGreaterThan(0.75)
})
test('count easing makes some counts more likely than others', () => {
  const fewer = countsOf('cubicIn')
  expect(fewer.filter(count => count === 1).length / fewer.length).toBeCloseTo(Math.cbrt(1 / 3), 1)
  const more = countsOf('cubicOut')
  expect(more.filter(count => count === 3).length / more.length).toBeCloseTo(Math.cbrt(1 / 3), 1)
})
test('a range without a min starts at 0, and one without a max reaches as far as the items it can select', () => {
  const selectedCounts = (sample: CustomSample) => new Set(selections(sample, 1000).map(items => items.length))
  expect(selectedCounts({
    items: letters,
    count: {max: 2},
  })).toEqual(new Set([0, 1, 2]))
  expect(selectedCounts({
    items: letters.slice(0, 4),
    count: {min: 2},
  })).toEqual(new Set([2, 3, 4]))
  expect(selectedCounts({
    items: letters.slice(0, 3),
    count: {},
  })).toEqual(new Set([0, 1, 2, 3]))
  // Items of weight 0 can’t be selected, so they don’t count toward the max of a shuffle or pick.
  const weighted = selections({
    items: letters.slice(0, 4),
    weights: [1, 0, 1, 1],
    method: 'pick',
    count: {min: 1},
  }, 1000)
  expect(new Set(weighted.map(items => items.length))).toEqual(new Set([1, 2, 3]))
  expect(weighted.flat()).not.toContain('b')
  expect(selectedCounts({
    items: letters.slice(0, 4),
    method: 'slice',
    count: {min: 3},
  })).toEqual(new Set([3, 4]))
  // An easing works on the resolved range.
  const eased = selections({
    items: letters.slice(0, 3),
    count: {
      min: 1,
      easing: 'cubicIn',
    },
  })
  expect(shareOf(eased, items => items.length === 1)).toBeCloseTo(Math.cbrt(1 / 3), 1)
  expect(createTextGraph([{
    items: letters,
    count: {max: 3},
  }], null).generate()).toBe('')
})
test('a larger count keeps the items of a smaller one for shuffle and pick, also weighted and eased', () => {
  for (const method of ['shuffle', 'pick'] satisfies Array<SampleMethod>) {
    const sample = (count: number): CustomSample => ({
      items: letters,
      count,
      method,
      weights: [2, 1, 2, 1, 2, 1],
      easing: 'sineInOut',
    })
    for (let seed = 0; seed < 200; seed++) {
      const full = must(createTextGraph([sample(5)], seed).trace().selections[0]).items
      for (const count of [1, 2, 4]) {
        const items = must(createTextGraph([sample(count)], seed).trace().selections[0]).items
        if (method === 'shuffle') {
          expect(items).toEqual(full.slice(0, count))
        } else {
          expect(full.filter(item => items.includes(item))).toEqual([...items])
        }
      }
    }
  }
})
test('a null seed takes the smallest count and the first items of positive weight, whatever the easing', () => {
  const plan = [
    {
      items: ['a', 'b', 'c', 'd'],
      weights: [0, 1, 0, 1],
      count: {
        min: 2,
        max: 2,
        easing: 'cubicOut',
      },
      easing: 'expoOut',
      joiner: '',
    },
    ' ',
    {
      items: letters,
      count: {
        min: 2,
        max: 4,
        easing: 'quintOut',
      },
      method: 'slice',
      easing: 'cubicOut',
      joiner: '',
    },
  ] as const satisfies Plan
  expect(createTextGraph(plan, null).generate()).toBe('bd ab')
})
test('validation names the invalid option of a sample', () => {
  const fails = (sample: object, path: string, message: RegExp) => {
    let error: unknown
    try {
      validatePlan([{
        items: ['a', 'b', 'c'],
        ...sample,
      }])
    } catch (error_) {
      error = error_
    }
    expect(error).toBeInstanceOf(PlanValidationError)
    expect((error as PlanValidationError).path).toBe(path)
    expect((error as PlanValidationError).message).toMatch(message)
  }
  fails({method: 'sample'}, 'plan[0].method', /“shuffle”, “pick” or “slice”/)
  fails({easing: 'bounce'}, 'plan[0].easing', /cubicIn/)
  fails({count: {
    min: 1,
    max: 2,
    easing: 'linear',
  }}, 'plan[0].count.easing', /easing curve/)
  fails({count: {min: 4}}, 'plan[0].count', /cannot exceed the 3 available items/)
  fails({count: {min: -1}}, 'plan[0].count.min', /nonnegative integer/)
  fails({count: {max: 1.5}}, 'plan[0].count.max', /nonnegative integer/)
  fails({count: {
    min: 2,
    max: 1,
  }}, 'plan[0].count', /min cannot be greater than max/)
  fails({
    weights: [1, 0, 1],
    count: {min: 3},
  }, 'plan[0].weights', /select 3 items, but only 2 have a positive weight/)
  fails({weights: [1, 1]}, 'plan[0].weights', /Expected 3 weights/)
  fails({weights: [1, -1, 1]}, 'plan[0].weights[1]', /finite number from 0 on/)
  fails({weights: [1, Infinity, 1]}, 'plan[0].weights[1]', /finite number/)
  fails({weights: [1, '1', 1]}, 'plan[0].weights[1]', /finite number/)
  fails({weights: {0: 1}}, 'plan[0].weights', /array/)
  fails({
    weights: [1, 0, 1],
    count: {
      min: 1,
      max: 3,
    },
  }, 'plan[0].weights', /select 3 items, but only 2 have a positive weight/)
  fails({
    method: 'slice',
    weights: [1, 1, 1],
  }, 'plan[0].weights', /no weights/)
  expect(() => validatePlan([{
    items: ['a', 'b'],
    weights: [0, 0],
    count: 0,
  }])).not.toThrow()
  expect(() => validatePlan([['a', 'b']].map(list => Object.assign(list, {weights: [1, 1]})))).toThrow(/plan\[0\]\.weights.*cannot have configuration/)
})
test('the parser reads the options of a sample as literal data', () => {
  const plan = parseSource("const plan = [{items: ['a', 'b', 'c'], weights: [2, 1, 1], method: 'pick', easing: 'cubicIn', count: {min: 1, max: 2, easing: 'sineInOut'}}]")
  const outputs = new Set(Array.from({length: 200}, (_, seed) => createTextGraph(plan, seed).generate()))
  expect(outputs).toEqual(new Set(['a', 'b', 'c', 'a and b', 'a and c', 'b and c']))
})
