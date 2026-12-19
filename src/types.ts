import type {EasingName} from 'stable-random'
import type tinyhand from 'tinyhand'

export type {EasingName} from 'stable-random'

/**
 * A finite number or an exact string that makes the decisions of a run reproducible, or `null` to take the first branch of every decision. A number counts as its decimal text, so `42` and `'42'` are the same seed.
 */
export type Seed = number | string | null

export interface TextGraphOptions {
  /**
   * Default seed for every generation. Per-call seeds override it without mutation.
   */
  readonly seed: Seed
}

/**
 * Constructor configuration: either a seed or an object containing that seed.
 */
export type TextGraphInput = tinyhand.Wrap<'seed', TextGraphOptions>

/**
 * A segment’s original indices in the plan and nested sample item arrays.
 */
export type SegmentId = ReadonlyArray<number>

export interface SegmentMetadata {
  readonly name?: string | undefined
}

export interface SegmentConfiguration {
  /**
   * Inclusion probability from 0 to 100.
   * @default 100
   */
  readonly chance?: number | undefined
  readonly prefix?: OuterJoiner | undefined
  readonly suffix?: OuterJoiner | undefined
}

export type OuterJoiner = {
  /**
   * Equal adjacent affixes merge unless both explicitly disable it.
   * @default true
   */
  readonly merge?: boolean | undefined
  readonly text: string
} | string

export type InnerJoiner = {
  readonly between: string
  readonly first?: string | undefined
  readonly last?: string | undefined
} | string

/**
 * A count range, both ends included.
 */
export type CountRange = {
  /**
   * How likely each count is, by the name of an easing curve: `cubicIn` favors `min`, `cubicOut` favors `max` and `sineInOut` both. Without it, every count is as likely as the others.
   */
  readonly easing?: EasingName | undefined
  /**
   * @default as many items as the sample can select: all of them, or for a weighted shuffle or pick, those of positive weight
   */
  readonly max?: number | undefined
  /**
   * @default 0
   */
  readonly min?: number | undefined
}

export type SampleCount = CountRange | number

/**
 * How a custom sample selects its items:
 * - `shuffle` selects distinct items and emits them in the order it drew them.
 * - `pick` selects distinct items and emits them in plan order.
 * - `slice` selects a run of neighboring items and emits them in plan order.
 */
export type SampleMethod = 'pick' | 'shuffle' | 'slice'

/**
 * A configurable sample of nested segments.
 */
export interface CustomSample extends SegmentConfiguration, SegmentMetadata {
  /**
   * How many items the sample selects, a number or a range.
   * @default 1
   */
  readonly count?: SampleCount | undefined
  /**
   * Favors items by their position, by the name of an easing curve: `cubicIn` favors the first items and `cubicOut` the last ones. For the slice method, it favors where the run starts.
   */
  readonly easing?: EasingName | undefined
  readonly items: ReadonlyArray<Segment>
  /**
   * @default {between: ', ', last: ' and '}
   */
  readonly joiner?: InnerJoiner | undefined
  /**
   * How the sample selects its items.
   * @default 'shuffle'
   */
  readonly method?: SampleMethod | undefined
  /**
   * How likely each item is compared with the others: a finite number from 0 on per item, in the order of the items. An item of weight 0 is never selected. The slice method takes none.
   */
  readonly weights?: ReadonlyArray<number> | undefined
}

/**
 * A shorthand sample that chooses one string or an empty choice from the list.
 */
export type ListSample = ReadonlyArray<string | null>

/**
 * A configurable sample or a shorthand list of strings and empty choices.
 */
export type Sample = CustomSample | ListSample

export interface IndefiniteArticle extends SegmentConfiguration, SegmentMetadata {
  readonly token: 'a'
}

export interface TextSegment extends SegmentConfiguration, SegmentMetadata {
  /**
   * Override the article heuristic when this text supplies the next word.
   */
  readonly an?: boolean | undefined
  readonly text: string
}

export interface JoinSegment extends SegmentConfiguration, SegmentMetadata {
  /**
   * Fallback text emitted only between surviving body content.
   */
  readonly joiner: string
}

/**
 * Segments in a fixed order, like a nested plan, that are included or left out together.
 */
export interface SequenceSegment extends SegmentConfiguration, SegmentMetadata {
  readonly sequence: Plan
}

export type SemanticSegment = IndefiniteArticle | JoinSegment | Sample | SequenceSegment | TextSegment

export type Segment = SemanticSegment | string | null
export type Plan = ReadonlyArray<Segment>

export interface SegmentReference {
  readonly id: SegmentId
  readonly name?: string
}

export type FragmentPart = 'article' | 'joiner' | 'prefix' | 'suffix' | 'text'

export interface FragmentSource extends SegmentReference {
  /**
   * Parent samples and sequences from outermost to innermost, excluding this fragment’s owner.
   */
  readonly ancestors: ReadonlyArray<SegmentReference>
  readonly part: FragmentPart
}

export interface Fragment extends FragmentSource {
  /**
   * Additional owners whose equal boundary text was merged into this fragment.
   */
  readonly contributors?: ReadonlyArray<FragmentSource>
  readonly text: string
}

export interface SampleSelection extends SegmentReference {
  readonly available: number
  /**
   * Selected positions before filtering children by their own chance.
   */
  readonly count: number
  /**
   * Selected items’ emitted contributions, including empty skipped items.
   */
  readonly items: ReadonlyArray<string>
  /**
   * Falls back to the source path when the sample has no name.
   */
  readonly name: string
  readonly path: string
  readonly skipReason?: 'chance'
  readonly text: string
}

export interface ArticleResolution extends SegmentReference {
  readonly article: 'a' | 'an'
  readonly nextWord: string
  readonly path: string
}

export interface GenerationResult {
  readonly articleResolutions: ReadonlyArray<ArticleResolution>
  /**
   * Concatenating fragment text reproduces text exactly.
   */
  readonly fragments: ReadonlyArray<Fragment>
  /**
   * Seed used for this run, including the automatically chosen seed when omitted.
   */
  readonly seed: Seed
  readonly selections: ReadonlyArray<SampleSelection>
  readonly text: string
}
