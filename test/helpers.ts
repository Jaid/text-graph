import type {Seed, Sentence} from '#src/main.ts'

import TextGraph from '#src/main.ts'

export const createTextGraph = (sentence: Sentence, seed?: Seed): TextGraph => new TextGraph(sentence, seed)

export const must = <Value>(value: Value | undefined): Value => {
  if (value === undefined) {
    throw new Error('Expected a fixture value')
  }
  return value
}
