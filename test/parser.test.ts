import {expect, test} from 'bun:test'

import {SentenceValidationError} from '#src/main.ts'
import {parseSource, SourceSyntaxError} from '#src/parser.ts'

import {examples} from './fixtures/examples.ts'
import {createTextGraph} from './helpers.ts'

test('every example source parses and generates deterministically', () => {
  for (const example of examples) {
    const sentence = parseSource(example.source)
    for (const seed of [0, 1, 42, 1337, 10_000, 4_294_967_295]) {
      const result = createTextGraph(sentence, seed).trace()
      expect(result.text.length).toBeGreaterThan(0)
      expect(result).toEqual(createTextGraph(sentence, seed).trace())
    }
  }
})
test('literal parser handles JSON, quoting, escapes, fences and trailing commas', () => {
  expect(parseSource('["a", "b"]')).toEqual(['a', 'b'])
  expect(parseSource("```typescript\nconst sentence = ['it\\'s', '\\u{1f34e}', '\\x41',];\n```")).toEqual(["it's", '🍎', 'A'])
  expect(parseSource('[{text: "URL", an: false,},]')[0]).toEqual({
    text: 'URL',
    an: false,
  })
  expect(() => parseSource('[{items: ["x"], count: 1, count: 0}]')).toThrow(/Duplicate property/)
})
test('quoted delimiters and declaration words inside type aliases remain string literals', () => {
  const source = `
    type Delimiters = '{' | '}' | '[' | ']' | '(' | ')' | '<' | '>'
    type DeclarationWords = 'type' | 'const' | 'let' | 'var' | 'export'
    type Shape = {opening: '{'; closing: '}'; values: ('[' | ']')[]}
    const sentence = ['literal']
  `
  expect(createTextGraph(parseSource(source), 0).generate()).toBe('literal')
})
test('quoted values cannot impersonate wrapper keywords or punctuation', () => {
  for (const source of ['"const" sentence = ["A"]', 'const "sentence" = ["A"]', '["A" "," "B"]', '[{text ":" "A"}]', '["A"] "as" "const"']) {
    expect(() => parseSource(source)).toThrow(SourceSyntaxError)
  }
})
test('syntax errors preserve full-input locations inside a fenced source', () => {
  const source = '\n```typescript\nconst sentence = [\n  "ok",\n  missing,\n]\n```\n'
  let caught: unknown
  try {
    parseSource(source)
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(SyntaxError)
  if (!(caught instanceof SourceSyntaxError)) {
    throw new Error('Expected a syntax error')
  }
  expect(caught.offset).toBe(source.indexOf('missing'))
  expect(caught.line).toBe(5)
  expect(caught.column).toBe(3)
})
test('syntax offsets count UTF-16 code units', () => {
  const source = 'const sentence = ["😀", missing]'
  let caught: unknown
  try {
    parseSource(source)
  } catch (error) {
    caught = error
  }
  if (!(caught instanceof SourceSyntaxError)) {
    throw new Error('Expected a syntax error')
  }
  expect(caught.offset).toBe(source.indexOf('missing'))
  expect(caught.line).toBe(1)
  expect(caught.column).toBe(source.indexOf('missing') + 1)
})
test('literal data errors remain validation errors after successful parsing', () => {
  expect(() => parseSource('[{text: "A", chance: 101}]')).toThrow(SentenceValidationError)
  expect(() => parseSource('[{text: "A", chance: null}]')).toThrow(SentenceValidationError)
})
test('input and size guards report their public error classes', () => {
  expect(() => {
    // @ts-expect-error TS2345 JavaScript callers can pass a value outside the static API.
    parseSource(null)
  }).toThrow(TypeError)
  expect(() => parseSource(' '.repeat(1_000_001))).toThrow(RangeError)
})
test('imports, expressions and trailing statements are rejected without execution', () => {
  const executionProbe = globalThis as typeof globalThis & {__textGraphExecuted?: boolean}
  executionProbe.__textGraphExecuted = false
  const sources = [
    'import sentence from "./sentence.js"',
    'const sentence = Array.from(["A"])',
    'const sentence = [someVariable]',
    '[{get text() {return "A"}}]',
    '[(() => { globalThis.__textGraphExecuted = true; return "bad"; })()]',
    '[`hello ${globalThis.__textGraphExecuted = true}`]',
    'globalThis.__textGraphExecuted = true; const sentence = ["bad"]',
    'const sentence = ["fine"]; globalThis.__textGraphExecuted = true',
  ]
  for (const source of sources) {
    expect(() => parseSource(source)).toThrow(SourceSyntaxError)
  }
  expect(executionProbe.__textGraphExecuted).toBe(false)
  delete executionProbe.__textGraphExecuted
})
