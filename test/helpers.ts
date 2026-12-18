import type {Plan, Seed} from '#src/main.ts'

import TextGraph from '#src/main.ts'

export const createTextGraph = (plan: Plan, seed?: Seed): TextGraph => new TextGraph(plan, seed)

export const must = <Value>(value: Value | undefined): Value => {
  if (value === undefined) {
    throw new Error('Expected a fixture value')
  }
  return value
}
