# Documentation and release

Maintain documentation in `docs/tldw/`. The root `readme.md` is generated; do not edit it directly. Run `bun run readme` to regenerate it.

`bun run build` regenerates the README and uses Bundil to create the npm package in `dist/text-graph/production/`, with `lib.js` and `lib.d.ts` as the root entry point and a separate entry for `text-graph/parser`. The tagged release workflow validates types, tests, lint and build before publishing that directory.

For reproducible development installs, use `bun install --frozen-lockfile`.
