# Plans

A `Plan` is a readonly array of segments. Custom-sample `items`, sequences and list samples accept readonly arrays, so plain arrays and `as const satisfies Plan` both work.

| Segment | Meaning |
| --- | --- |
| `'literal text'` | Emit exactly this string. |
| `null` | Emit nothing; useful as an optional sample item. |
| `{text: 'apple'}` | Emit text with optional metadata, configuration and an article hint. |
| `[null, 'A', 'B']` | `ListSample`: choose a string or an empty (`null`) choice. |
| `{items: ['A', 'B']}` | `CustomSample`: sample nested segments, optionally choosing multiple. |
| `{sequence: ['A', ['b', 'c']]}` | `SequenceSegment`: emit nested segments in order, included or left out together. |
| `{token: 'a'}` | Emit `a` or `an` based on the next emitted word. |
| `{joiner: ' '}` | Emit a fallback separator when body content survives on both sides. |

Every configurable object segment accepts `name`, `prefix`, `suffix` and `chance`. A primitive string is always literal; wrap it in `{text: '…'}` to attach these properties. A `ListSample` is a bare array of strings or `null` without configuration.

## Defaults

| Property | Default |
| --- | --- |
| `CustomSample.count` | `1` |
| `CountRange.min` | `0` |
| `CountRange.max` | As many items as the sample can select. |
| `CustomSample.method` | `'shuffle'` |
| `CustomSample.weights` | Every item is as likely as the others. |
| `CustomSample.easing` and `CountRange.easing` | No easing; every item and count is as likely as the others. |
| `CustomSample.joiner` | `{between: ', ', last: ' and '}` |
| `SegmentConfiguration.chance` | `100` |
| `prefix` and `suffix` | No affix. |
| `OuterJoiner.merge` | `true` |
| `TextSegment.an` | Infer the article from the emitted word. |

Properties with defaults are optional in the public types. Explicit `undefined` is treated as omission for optional properties. `null` is invalid for configuration properties, but valid as an empty segment. `SegmentConfiguration` applies to all object-style semantic segments, including custom samples, sequences, articles, text and fallback joiners. List samples have no configuration.

## List samples

`Sample` is the union of a configurable `CustomSample` and a shorthand `ListSample`:

```ts
type Sample = CustomSample | ListSample
type ListSample = ReadonlyArray<string | null>
```

A `ListSample` is a complete segment: it selects **exactly one** entry from a nonempty list. Entries may be strings or `null`; a selected `null` emits nothing. It is equivalent to a custom sample with just `items`, but it has no configuration or name:

```ts
const plan = [
  'Paint ',
  {token: 'a', suffix: ' '},
  ['oil painting', 'abstract landscape'],
] as const satisfies Plan

const textGraph = new TextGraph(plan, 42)
const result = textGraph.trace()
// The selected subject has an original index ID such as [2, 1].
```

The outer array is always the plan. `['A', 'B']` emits `AB`; `[['A', 'B']]` samples one of the two strings. In particular, `[[null, 'hello']]` yields either `''` or `'hello'` with equal probability; `[null, 'hello']` alone is a plan that always emits `'hello'`. `null` is weighted like any other item, not removed before sampling. `ListSample` entries must be strings or `null` – not objects, numbers or nested arrays. Use `CustomSample` for options such as `count`, `chance`, `prefix`, `suffix`, `joiner` or `name`, or to sample arbitrary nested segments.

## Custom samples and counts

```ts
const sample = {
  name: 'colors',
  items: ['red', 'green', 'blue'],
  count: {min: 0, max: 2},
  joiner: {between: ', ', last: ' and '},
}
```

`CustomSample.count` is a nonnegative integer or an inclusive `{min, max}` range. Either end can be left out: `{max: 2}` selects up to 2 items, possibly none, and `{min: 2}` at least 2, up to as many as the sample can select. That is all of its items, or for a weighted shuffle or pick, those of positive weight. A custom sample chooses distinct **positions** in random order. If two positions contain equal strings, both can be chosen. Nested custom and list samples are allowed as items. A list sample always selects one position, including `null` entries.

The maximum count must not exceed `items.length`. To represent an empty pool, use `{items: [], count: 0}` rather than an empty `ListSample`. A fixed count of zero emits nothing, including no prefix or suffix.

Inner joiners are inserted only between surviving child outputs; a selected `null` adds no joiner or sample affixes. A string supplies every gap. For an object joiner, `first` replaces the first gap and `last` replaces the final gap; `last` takes precedence when there are exactly two outputs. Empty outputs do not leave stray inner separators.

## Selecting items

A custom sample decides how it selects its items with `method`, `weights` and `easing`, and how many with an eased `count`:

```ts
const moods = {
  items: ['calm', 'eerie', 'joyful', 'unusual'],
  weights: [4, 1, 2, 1],
  method: 'pick',
  count: {min: 1, max: 3, easing: 'cubicIn'},
  joiner: ' and ',
}
```

| `method` | Selects |
| --- | --- |
| `'shuffle'` | distinct items, emitted in the order they were drawn |
| `'pick'` | distinct items, emitted in plan order, like adjectives that have an order of their own |
| `'slice'` | a run of neighboring items, emitted in plan order, like consecutive steps |

`weights` holds a finite number from `0` on per item, in the order of the items. Each draw favors an item in proportion to its weight among the items still available, and an item of weight `0` is never selected, so at least `count.max` items need a positive weight, or `count.min` without a max. A slice selects neighboring items, so it takes no weights.

`easing` favors items by their position with the name of an easing curve from [stable-random](https://github.com/Jaid/stable-random): `sine`, `cubic`, `quart`, `quint`, `expo` or `circ`, from gentle to steep, each as `In`, `Out` or `InOut`, like `'cubicIn'`. A draw lands somewhere along the items still available, laid out in plan order, each as wide as its weight, and the curve reshapes where it lands: `cubicIn` favors the first items, `cubicOut` the last ones and `sineInOut` both ends. For a slice, it favors where the run starts.

An easing in a count range makes some counts more likely than others. `{min: 1, max: 3, easing: 'cubicIn'}` selects 1 item about 69% of the time, 2 items 18% and 3 items 13%; `cubicOut` turns that around.

Shuffles and picks draw their items one after another, so for the same seed, a larger count adds items without replacing any. A slice can start elsewhere for every count.

## Sequences

An array inside a plan is a list sample, so it can’t group segments. A `SequenceSegment` does: it emits its segments in order, like a nested plan, and is included or left out as a whole.

```ts
const plan = [
  'Please enhance this image',
  {
    chance: 50,
    prefix: '; ',
    sequence: [['Recover', 'Restore'], ' fine details and ', ['contrast', 'texture']],
  },
] as const satisfies Plan
```

This emits `Please enhance this image` or one of four endings like `Please enhance this image; Restore fine details and texture`. A sequence can be a sample item, so a sample can choose between multi-part phrases, and it can be empty. It makes no decisions of its own unless its chance is between `0` and `100`, but its segments get IDs below its own like the items of a sample, so wrapping segments in a sequence changes what a seed generates for them. Fallback joiners and articles see across its boundaries, except that joiners don’t reach past a prefix or suffix of its own. Its segments’ fragments list it among their `ancestors`, but a sequence isn’t a sample and adds no entry to `selections`.

## Inclusion chance

```ts
const plan = [
  'A',
  {text: ' vivid', chance: 50},
  ' painting',
] satisfies Plan
```

`chance` is a finite percentage from `0` to `100` on configurable semantic segments (including `CustomSample`), including fractional values. A failed chance omits the whole segment and its affixes. A skipped sample does not roll any of its children.

A list sample containing `[null, 'hello']` behaves roughly like `{text: 'hello', chance: 50}`. Both emit `'hello'` about half the time, but one rolls a choice and the other a chance, so they need not agree for the same seed. A failed chance skips the segment’s count and choices. Selected children that fail their own chance are not replaced with other items; a sample’s count describes selected positions, not a guaranteed number of emitted outputs.

## Decisions

A seeded run rolls its decisions with [stable-random](https://github.com/Jaid/stable-random): whether a segment with a chance is included, how many items a sample with a count range selects and which items, as its method, weights and easings say. Each decision is rolled from the seed, the [ID](#segment-ids-and-names) of the segment that makes it and what it decides, never from other decisions. For the same seed, editing a segment leaves the decisions of every other segment as they were, its descendants included, as long as their IDs stay the same. Segment names are metadata and do not influence decisions.

IDs are positions, though. Inserting or removing a segment changes the IDs of the segments after it, and wrapping segments in a sequence changes theirs, so these decide anew.

A shuffle or pick draws its items one after another, so a larger count adds items without replacing any, while a slice can start elsewhere for every count.

# Joining without normalization

Text is concatenated exactly. The library does not trim output, collapse spaces, insert spaces around words or change punctuation. Leading, repeated and trailing whitespace in literal text is preserved. A whitespace-only body is meaningful output.

Prefixes and suffixes appear only when their segment emits a body. For a sample or sequence, that body needs text or an article; one that only passes through fallback joiners emits them without its own prefix and suffix. Fallback joiners at the start or end of such a body don’t reach past its prefix or suffix, so they never separate it from its own affixes. They accept either a string or `{text: string, merge?: boolean}`.

```ts
const textGraph = new TextGraph([
  {text: 'A', suffix: ' '},
  {text: 'B', prefix: ' '},
])
textGraph.generate(0) // 'A B'
```

An adjoining suffix and prefix with **equal complete strings** merge into one unless both explicitly set `merge: false`. An omitted `merge` is `true`. Empty or skipped segments expose the next surviving boundary.

```ts
const textGraph = new TextGraph([
  {text: 'A', suffix: {text: ' ', merge: false}},
  {text: 'B', prefix: {text: ' ', merge: false}},
])
textGraph.generate(0) // 'A  B'
```

Only a suffix followed by a prefix can merge. Literal whitespace blocks that adjacency. Nested prefix–prefix or suffix–suffix pairs remain distinct, and an affix participates in an outer merge only once.

## Fallback joiners

Use a `JoinSegment` when optional content may otherwise remove a needed separator:

```ts
const plan = [
  'Hello',
  {name: 'fallback', joiner: ' '},
  {text: 'beautiful', chance: 50, prefix: ' ', suffix: ' '},
  {name: 'fallback', joiner: ' '},
  'world',
] as const satisfies Plan
```

This emits either `Hello beautiful world` or `Hello world`. A fallback is active only when real body content exists before and after it, after sampling and chance. Leading, trailing and isolated fallback joiners emit nothing. Joiners cannot anchor one another, and a sample or sequence that contains only joiners emits them without its affixes.

The most common fallback is a single space, so the package exports it as `space`:

```ts
import TextGraph, {space} from 'text-graph'

const textGraph = new TextGraph(['Please', space, [null, 'quickly'], space, 'paint', space, ['an owl', 'a fox']])
```

This emits `Please paint an owl`, `Please quickly paint a fox` and the other two combinations. For paragraphs, `pilcrow` separates surviving content with a blank line (`\n\n`). Both are frozen `JoinSegment` objects, so plans can share them freely. They have no name; write `{name: '…', joiner: ' '}` where a trace should label the separator.

## Sentences

`spaced(…segments)` builds a sequence that puts `space` between its segments. `sentence(…segments)` does the same and ends with a period, which makes it a grammatical sentence. `sentence.question(…)` ends with `?` and `sentence.exclamation(…)` with `!`. Use `spaced` for words that don’t end a sentence and to join several sentences:

```ts
import TextGraph, {sentence, spaced} from 'text-graph'

const textGraph = new TextGraph([
  spaced(
    sentence('Paint', {token: 'a'}, ['owl', 'apple'], [null, 'at dawn']),
    sentence.question('Is', ['it', 'this'], 'done'),
  ),
])
```

This emits texts like `Paint an owl at dawn. Is it done?`. No space is added before a literal string that starts with whitespace or closing punctuation, so `sentence('a huge sun', '. Add', 'a glow')` reads `a huge sun. Add a glow.`, and none after a literal string that ends with whitespace. No space is added next to a joiner either, so `spaced('First paragraph.', pilcrow, 'Second paragraph.')` separates the two with only a blank line. A `null` or empty string gets no space of its own, so the spacing around it follows its neighbors. The added joiners take positions in `sequence`, so `spaced('A', 'B')` gives `B` the index `2`.

The end mark of a sentence is the sequence’s suffix, so it appears only if a segment emits text or an article; a sentence whose segments all come out empty emits nothing. Spread the result to configure it, like `{...sentence('Maybe'), chance: 50}`.

Equal adjacent fallbacks coalesce, including when omitted segments lie between them. Different fallback strings remain distinct. A neighboring segment’s facing suffix or prefix can swallow an identical fallback if that affix allows merging.

| Left suffix `merge` | Right prefix `merge` | Output around a matching fallback space |
| --- | --- | --- |
| `true` | `true` | `A B` |
| `true` | `false` | `A B` |
| `false` | `true` | `A B` |
| `false` | `false` | `A   B` |

The last row preserves the suffix, fallback and prefix. A `JoinSegment`’s own prefix and suffix do not swallow its body.

# Indefinite articles

`{token: 'a'}` resolves after selection and joining. It looks ahead to the first emitted word, skipping punctuation and omitted segments. Words can span fragments.

```ts
const apple = new TextGraph([{token: 'a', suffix: ' '}, 'apple'])
const university = new TextGraph([{token: 'a', suffix: ' '}, 'university'])
const sql = new TextGraph([{token: 'a', suffix: ' '}, {text: 'SQL query', an: true}])
apple.generate(0) // 'an apple'
university.generate(0) // 'a university'
sql.generate(0) // 'an SQL query'
```

The English heuristic handles common silent consonants, vowel sounds and initialisms. It is not a pronunciation dictionary. Use `an: true` or `an: false` on a `TextSegment` for deliberate or ambiguous pronunciation. The hint applies to that text body; a preceding word emitted by its prefix determines the article first. With no following word, the token emits `a`.
