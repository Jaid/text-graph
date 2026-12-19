import type {Plan, Segment} from './types.ts'

import {easingNames} from 'stable-random'

import {MAX_DEPTH, MAX_SEGMENTS} from './internal.ts'

const commonKeys = ['name', 'prefix', 'suffix', 'chance']
const sampleMethods = ['shuffle', 'pick', 'slice']
interface ValidationState {
  readonly ancestors: WeakSet<object>
  visited: number
}

/**
 * Validate data and return the original plan without rewriting it.
 */
export function validatePlan(value: unknown): Plan {
  checkArray(value, 'plan', 0, {
    visited: 0,
    ancestors: new WeakSet,
  })
  return value
}

function fail(message: string, path: string): never {
  throw new PlanValidationError(message, {path})
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function checkKeys(value: Record<string, unknown>, allowed: ReadonlyArray<string>, path: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      fail(`Unknown property “${key}”.`, path)
    }
  }
}
function checkString(value: unknown, path: string): asserts value is string {
  if (typeof value !== 'string') {
    fail('Expected a string.', path)
  }
}
function checkOuterJoiner(value: unknown, path: string): void {
  if (typeof value === 'string') {
    return
  }
  if (!isRecord(value)) {
    fail('Expected a string or { text, merge? }.', path)
  }
  checkKeys(value, ['text', 'merge'], path)
  checkString(value.text, `${path}.text`)
  if (value.merge !== undefined && typeof value.merge !== 'boolean') {
    fail('Expected true or false.', `${path}.merge`)
  }
}
function checkInnerJoiner(value: unknown, path: string): void {
  if (typeof value === 'string') {
    return
  }
  if (!isRecord(value)) {
    fail('Expected a string or { between, first?, last? }.', path)
  }
  checkKeys(value, ['between', 'first', 'last'], path)
  checkString(value.between, `${path}.between`)
  for (const key of ['first', 'last']) {
    if (value[key] !== undefined) {
      checkString(value[key], `${path}.${key}`)
    }
  }
}
function checkEasing(value: unknown, path: string): void {
  if (!easingNames.some(name => name === value)) {
    fail(`Expected the name of an easing curve: ${easingNames.join(', ')}.`, path)
  }
}
function checkWeights(value: unknown, length: number, needed: number, path: string): void {
  if (!Array.isArray(value)) {
    fail('Expected an array with a weight per item.', path)
  }
  if (value.length !== length) {
    fail(`Expected ${length} weight${length === 1 ? '' : 's'}, one per item, but got ${value.length}.`, path)
  }
  let positive = 0
  // Holes come up as undefined.
  for (const [index, weight] of (value as Array<unknown>).entries()) {
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0) {
      fail('A weight must be a finite number from 0 on.', `${path}[${index}]`)
    }
    if (weight > 0) {
      positive++
    }
  }
  if (positive < needed) {
    fail(`The count can select ${needed} item${needed === 1 ? '' : 's'}, but only ${positive} ${positive === 1 ? 'has' : 'have'} a positive weight.`, path)
  }
}
/**
 * Validate a count and return its range, leaving out a `max` that defaults to the items the sample can select.
 */
function checkCount(value: unknown, path: string): {
  max?: number
  min: number
} {
  if (value === undefined) {
    return {
      min: 1,
      max: 1,
    }
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0) {
      fail('Count must be a nonnegative integer.', path)
    }
    return {
      min: value,
      max: value,
    }
  }
  if (value === null) {
    fail('Count cannot be null.', path)
  }
  if (!isRecord(value)) {
    fail('Expected an integer or a { min?, max? } range.', path)
  }
  checkKeys(value, ['min', 'max', 'easing'], path)
  if (value.easing !== undefined) {
    checkEasing(value.easing, `${path}.easing`)
  }
  for (const key of ['min', 'max']) {
    const end = value[key]
    if (end !== undefined && (typeof end !== 'number' || !Number.isSafeInteger(end) || end < 0)) {
      fail('Expected a nonnegative integer.', `${path}.${key}`)
    }
  }
  const min = (value.min ?? 0) as number
  const max = value.max as number | undefined
  if (max !== undefined && min > max) {
    fail('min cannot be greater than max.', path)
  }
  return {
    min,
    ...max === undefined ? {} : {max},
  }
}
function checkArray(value: unknown, path: string, depth: number, state: ValidationState): asserts value is Plan {
  if (!Array.isArray(value)) {
    fail('Expected an array of segments.', path)
  }
  for (let index = 0; index < value.length; index++) {
    const itemPath = `${path}[${index}]`
    if (!Object.hasOwn(value, index)) {
      fail('Sparse arrays are not supported; provide a segment at every index.', itemPath)
    }
    const item: unknown = value[index]
    checkSegment(item, itemPath, depth, state)
  }
}
function checkSegment(value: unknown, path: string, depth: number, state: ValidationState): asserts value is Segment {
  state.visited++
  if (state.visited > MAX_SEGMENTS) {
    fail(`Use at most ${MAX_SEGMENTS.toLocaleString('en-US').replaceAll(',', ' ')} segments.`, path)
  }
  if (depth > MAX_DEPTH) {
    fail(`Nesting cannot exceed ${MAX_DEPTH} levels.`, path)
  }
  if (value === null || typeof value === 'string') {
    return
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      fail('List samples require at least one entry.', path)
    }
    for (const key of Object.keys(value)) {
      if (!/^(?:0|[1-9]\d*)$/.test(key)) {
        fail('List samples cannot have configuration; use { items } instead.', `${path}.${key}`)
      }
    }
    for (let index = 0; index < value.length; index++) {
      const itemPath = `${path}[${index}]`
      if (!Object.hasOwn(value, index)) {
        fail('Sparse arrays are not supported; provide a choice at every index.', itemPath)
      }
      if (value[index] !== null && typeof value[index] !== 'string') {
        fail('List samples contain only strings or null; use { items } to sample segments.', itemPath)
      }
      checkSegment(value[index], itemPath, depth + 1, state)
    }
    return
  }
  if (!isRecord(value)) {
    fail('Expected text, a sample, a sequence, an article token or a joiner.', path)
  }
  if (state.ancestors.has(value)) {
    fail('Samples and sequences cannot contain circular references.', path)
  }
  for (const key of ['items', 'sequence', 'token', 'text', 'joiner']) {
    if (key in value && !Object.hasOwn(value, key)) {
      fail(`“${key}” must be an own property.`, `${path}.${key}`)
    }
  }
  if (value.name !== undefined) {
    checkString(value.name, `${path}.name`)
  }
  for (const key of ['prefix', 'suffix']) {
    if (value[key] !== undefined) {
      checkOuterJoiner(value[key], `${path}.${key}`)
    }
  }
  if (value.chance !== undefined && (typeof value.chance !== 'number'
      || !Number.isFinite(value.chance) || value.chance < 0 || value.chance > 100)) {
    fail('Chance must be a finite percentage from 0 to 100.', `${path}.chance`)
  }
  if (Object.hasOwn(value, 'items')) {
    checkKeys(value, [...commonKeys, 'joiner', 'items', 'count', 'method', 'weights', 'easing'], path)
    if (!Array.isArray(value.items)) {
      fail('Expected an array of segments.', `${path}.items`)
    }
    const range = checkCount(value.count, `${path}.count`)
    // Without a max, the count reaches as far as the items the sample can select, which has to include the min.
    const needed = range.max ?? range.min
    if (needed > value.items.length) {
      fail(`Count cannot exceed the ${value.items.length} available item${value.items.length === 1 ? '' : 's'}; sampling uses each item at most once.`, `${path}.count`)
    }
    if (value.method !== undefined && !sampleMethods.some(method => method === value.method)) {
      fail('Expected “shuffle”, “pick” or “slice”.', `${path}.method`)
    }
    if (value.easing !== undefined) {
      checkEasing(value.easing, `${path}.easing`)
    }
    if (value.weights !== undefined) {
      if (value.method === 'slice') {
        fail('A slice selects neighboring items, so it takes no weights.', `${path}.weights`)
      }
      checkWeights(value.weights, value.items.length, needed, `${path}.weights`)
    }
    if (value.joiner !== undefined) {
      checkInnerJoiner(value.joiner, `${path}.joiner`)
    }
    state.ancestors.add(value)
    checkArray(value.items, `${path}.items`, depth + 1, state)
    state.ancestors.delete(value)
  } else if (Object.hasOwn(value, 'sequence')) {
    checkKeys(value, [...commonKeys, 'sequence'], path)
    state.ancestors.add(value)
    checkArray(value.sequence, `${path}.sequence`, depth + 1, state)
    state.ancestors.delete(value)
  } else if (Object.hasOwn(value, 'token')) {
    checkKeys(value, [...commonKeys, 'token'], path)
    if (value.token !== 'a') {
      fail('The supported token is “a”.', `${path}.token`)
    }
  } else if (Object.hasOwn(value, 'text')) {
    checkKeys(value, [...commonKeys, 'text', 'an'], path)
    checkString(value.text, `${path}.text`)
    if (value.an !== undefined && typeof value.an !== 'boolean') {
      fail('Expected true or false.', `${path}.an`)
    }
  } else if (Object.hasOwn(value, 'joiner')) {
    checkKeys(value, [...commonKeys, 'joiner'], path)
    checkString(value.joiner, `${path}.joiner`)
  } else {
    fail('Expected a sample with items, a sequence, an article token, text or a joiner.', path)
  }
}

export class PlanValidationError extends TypeError {
  readonly path: string

  constructor(message: string, options: {readonly path: string}) {
    // eslint-disable-next-line unicorn/custom-error-definition -- Include the data path in the diagnostic.
    super(`${options.path}: ${message}`)
    this.name = 'PlanValidationError'
    this.path = options.path
  }
}
