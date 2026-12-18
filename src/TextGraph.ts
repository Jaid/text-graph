import type {GenerationResult, Plan, Seed, TextGraphInput} from './types.ts'

import tinyhand from 'tinyhand'

import {runPlan} from './generate.ts'
import {normalizeSeed} from './seed.ts'
import {validatePlan} from './validate.ts'

/**
 * Generate text from a reusable plan, with an optional default seed.
 */
export default class TextGraph {
  readonly plan: Plan
  readonly seed: Seed | undefined

  constructor(plan: Plan, options?: TextGraphInput) {
    this.plan = validatePlan(plan)
    if (options !== undefined) {
      const {seed} = tinyhand('seed', options)
      normalizeSeed(seed)
      this.seed = seed
    }
  }

  /**
   * Generate text using a call-specific seed, the instance seed or a fresh seed.
   * A call-specific seed does not change the instance’s default. A `null` seed takes the first branch of every decision.
   */
  generate(seed?: Seed): string {
    return this.trace(seed).text
  }

  /**
   * Run generation and return the text, seed, selections and source provenance.
   * Uses the same seed rules as generate; it does not inspect a previous run.
   */
  trace(seed?: Seed): GenerationResult {
    const selectedSeed = seed === undefined ? this.seed : seed
    return runPlan(this.plan, selectedSeed === undefined ? Math.floor(Math.random() * 4_294_967_296) : selectedSeed)
  }
}
