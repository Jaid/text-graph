# TextGraph

The default export is the `TextGraph` class. Construct it with a plan once, then call `generate()` for text or `trace()` for detailed output.

```ts
import TextGraph from 'text-graph'

const plan = [
  'The ',
  ['sky', 'dog', 'cat'],
  ' is ',
  ['blue', 'green', 'red'],
  '.',
]

const textGraph = new TextGraph(plan, 'gallery')
const text = textGraph.generate()
const result = textGraph.trace()
// result.text === text
```

## Constructor

```ts
new TextGraph(plan)
new TextGraph(plan, 42)
new TextGraph(plan, 'gallery')
new TextGraph(plan, {seed: 42})
new TextGraph(plan, {seed: 'gallery'})
new TextGraph(plan, null)
```

The second argument is optional. When supplied, it is a `number`, a `string`, `null` or a `TextGraphOptions` object with a required `seed`. The constructor uses `tinyhand` to normalize the shorthand forms. `TextGraphInput` is `tinyhand.Wrap<'seed', TextGraphOptions>`.

The plan is validated immediately and before each run. Construction and generation never mutate it. The instance retains the original plan reference rather than cloning it, so valid caller edits affect subsequent runs; invalid edits are rejected before generation. Readonly and frozen plans are supported. Constructor options are read once, not retained as mutable configuration.

## Generation and tracing

| Member | Result |
| --- | --- |
| `generate(seed?)` | Run the plan once and return the exact text. |
| `trace(seed?)` | Perform a generation run and return a `GenerationResult`. |
| `plan` | Readonly reference to the input plan. |
| `seed` | Readonly default seed, or `undefined` for an unseeded instance. |

Both methods accept an optional number, string or `null` override, **not** an options object. A call-specific seed takes precedence over the instance seed without changing it:

```ts
const textGraph = new TextGraph(plan, {seed: 'default'})
const original = textGraph.generate()
const alternate = textGraph.generate('alternate')
const detailed = textGraph.trace('alternate')
// alternate === detailed.text
// textGraph.generate() === original
// textGraph.seed === 'default'
```

Each explicitly seeded run starts from that seed; repeated calls do not advance a persistent random stream. `0` and `''` are valid seeds, not requests for randomness. Omitted or `undefined` method arguments use the instance default.

Without either an instance seed or a call-specific seed, each run draws one fresh unsigned 32-bit seed using `Math.random()`. `trace()` reports it so the result can be reproduced:

```ts
const textGraph = new TextGraph(plan)
const result = textGraph.trace()
const replay = textGraph.generate(result.seed)
// replay === result.text
```

`trace()` is a new generation run, not an inspection of the last `generate()` call. Two unseeded calls may differ. With the same plan and explicit seed, `trace(seed).text` equals `generate(seed)`. Each trace is a fresh result object; modifying a previous result cannot change later runs.

## Seed values

Numeric seeds are integers from `0` through `4294967295`, inclusive. Invalid numbers throw `RangeError`. String seeds may be empty and are case-sensitive: whitespace and Unicode are preserved without normalization, and a numeric-looking string is not coerced to a number. Strings are reduced to a stable unsigned 32-bit state using FNV-1a over UTF-16 code units; like any 32-bit hash, collisions are possible. Seeded runs do not use ambient randomness.

A `null` seed takes the first branch of every decision instead of a random one: the first item of a list sample, the smallest count of a custom sample with its items in order, and the inclusion of every segment whose chance isn’t `0`. It shows the plan’s first path, like a default reading, and never uses ambient randomness. `trace()` reports it as `seed: null`.

Other seed types throw `TypeError`. Supplying an options object without a valid `seed` also fails; omit the second argument to create an unseeded instance.

## Additional exports

| Export | Result |
| --- | --- |
| `space` | A frozen `{joiner: ' '}` fallback joiner. |
| `pilcrow` | A frozen `{joiner: '\n\n'}` fallback joiner for paragraph breaks. |
| `spaced(…segments)` | A `SequenceSegment` that joins segments with `space`, except next to closing punctuation, whitespace, joiners and empty segments. |
| `sentence(…segments)` | Like `spaced`, but ending with `.`; `sentence.question` and `sentence.exclamation` end with `?` and `!`. |
| `validatePlan(value)` | Return the same input after validation, typed as `Plan`, without normalizing or copying it. |
| `PlanValidationError` | A `TypeError` with a `path`, such as `plan[2].items[0].chance`. |
| `parseSource(source)` from `text-graph/parser` | Parse and validate literal plan data without evaluating code. |
| `SourceSyntaxError` from `text-graph/parser` | A `SyntaxError` with `offset`, `line` and `column`. |

The root exports the public types, including `Seed`, `TextGraphOptions`, `TextGraphInput`, `Plan`, `Segment`, `SemanticSegment`, `Sample`, `CustomSample`, `ListSample`, `SequenceSegment`, `TextSegment`, `IndefiniteArticle`, `JoinSegment`, `SegmentMetadata`, `SegmentConfiguration`, `InnerJoiner`, `OuterJoiner` and `GenerationResult`.
