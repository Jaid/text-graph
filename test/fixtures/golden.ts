import type {Plan} from '#src/main.ts'

// Seeded outputs must stay stable across releases so that stored seeds reproduce the same text. They also pin the rolls of stable-random.
export const goldenPlan = [
  {
    text: 'Paint',
    suffix: ' ',
  },
  {
    token: 'a',
    prefix: ' ',
    suffix: ' ',
  },
  {
    name: 'style',
    chance: 50,
    items: ['elegant', 'bold', 'unique'],
    count: {
      min: 0,
      max: 2,
    },
    joiner: ' ',
    prefix: ' ',
    suffix: ' ',
  },
  {joiner: ' '},
  {
    name: 'subject',
    items: ['portrait', 'abstract landscape', 'oil painting'],
    prefix: ' ',
  },
  '.',
] as const satisfies Plan

export const goldenCases = [
  {
    seed: 0,
    text: 'Paint an abstract landscape.',
    style: [],
    skipped: true,
  },
  {
    seed: 1,
    text: 'Paint an elegant oil painting.',
    style: ['elegant'],
    skipped: false,
  },
  {
    seed: 4,
    text: 'Paint a bold unique portrait.',
    style: ['bold', 'unique'],
    skipped: false,
  },
  {
    seed: 13,
    text: 'Paint a portrait.',
    style: [],
    skipped: true,
  },
  {
    seed: 42,
    text: 'Paint a unique bold oil painting.',
    style: ['unique', 'bold'],
    skipped: false,
  },
  {
    seed: 4_294_967_295,
    text: 'Paint an oil painting.',
    style: [],
    skipped: false,
  },
  {
    seed: -1,
    text: 'Paint an elegant portrait.',
    style: ['elegant'],
    skipped: false,
  },
  {
    seed: '',
    text: 'Paint an elegant unique portrait.',
    style: ['elegant', 'unique'],
    skipped: false,
  },
  {
    seed: 'gallery',
    text: 'Paint an abstract landscape.',
    style: [],
    skipped: true,
  },
  {
    seed: '🎨',
    text: 'Paint an abstract landscape.',
    style: [],
    skipped: false,
  },
] as const
