# Dashtan engine tests

The whole suite: the pure engine (`src/engine.js`), data helpers, and the UI (components mounted
in jsdom, `ui-smoke.test.js` mounting the real `<App/>`). Node's built-in `node:test` and
`node:assert/strict`, Node 22; JSX is bundled on the fly with esbuild. `index.html` is only the Vite
shell now — nothing is extracted from it.

## Run

```bash
npm test            # needs node_modules installed on the machine that runs it
```
Install dependencies on the same OS you test on: `node_modules` holds native binaries, so a copy
installed on macOS fails hundreds of tests under Linux, and the reverse.
`--test-concurrency=1` in `package.json` is load-bearing (see `../AGENTS.md`, Verification).

## How this works

`extract-engine.js` keeps its old name but extracts nothing any more: `loadEngine()` simply
`require`s `../src/engine.js`, a real ES module. The tests run against the actual app code, not a
copy. UI tests bundle the component they need with esbuild (`.png` → dataurl) and mount it in
jsdom; copy an existing file's harness rather than writing a new one.

## Files

One file per concern, named after it; `ls test/` is the index (a hand-kept table here went
stale). The two highest-risk files are `analyze.test.js` and `detect-thermal-shift.test.js`.
Non-test helpers: `extract-engine.js` (`loadEngine()`), `test-harness-leak-fixes.cjs`
(`closeEsbuildSockets`), and the `*.cjs` fixtures they name.

**Where the V-numbers come from** (answered 2026-07-24 — this section previously said there was no
the original engine spec and that the labels were arbitrary internal numbers; both were wrong):

- **V1–V29** were defined in the original engine spec, the 2026-06-23 spec written against the app when it
  was still a single `index.html`. It was never committed, so it looked absent — it was recovered
  from a personal backup and is kept as an internal record.
- **V30–V35** come from the bleed-classifier redesign (an internal record).
- **V36 onward** were added by individual fix sessions; each is explained by the comment above it.

Read the archived spec for provenance only. It describes the pre-modular engine; the bleed
classifier, the luteal model and the irregularity thresholds have all changed since. **These test
files remain the canonical description of current behaviour** — of *why* each expected value is
what it is, including the subtle cases that needed actually running the code to resolve rather
than reading it. If a test's expected value looks surprising, read the comment above that specific
test before assuming the test is wrong.

## Tests intentionally pinned to "weird" verified behavior

A few tests exist specifically to lock in behavior that reads as unusual on first glance, so
nobody "fixes" it back to the more intuitive-but-wrong assumption without a deliberate decision:

- **`sanitizeEntry: out-of-range bbt is DROPPED, not clamped`** — `sanitizeEntry` does whitelist
  admission, not clamping. A `bbt` outside `[30, 45]` doesn't get pulled to the boundary, the
  whole field disappears. Don't change this test to expect clamping.
- **`gap guard boundary` (in `detect-thermal-shift.test.js`)** — the code comment near the gap
  guard says "12 days," but the actual effective boundary in the tested construction is 10 days,
  because the filter applies per baseline reading against the candidate, not as a single
  precomputed gap. Verified, intentional — don't "fix" the test to match the comment.
- **`manual notPeriod override + only-data fallback can coexist`** — a bleed episode can end up
  with `classification: 'period'` and `manual: true` at the same time. This is a real, reachable
  state via the "only-data" fallback, not a bug to "fix" by making them mutually exclusive.
- **`possiblePregnancy can be true while phase is still "pms"`** — `analyze()`'s phase calculation
  never reads `possiblePregnancy`. This is current, verified behavior, not an endorsement that
  it's the right UX. If product direction changes this intentionally, update the test alongside
  the change, don't just delete it.
- **`lutealSamples and ovulatoryCycles are always identical`** — both fields are the same
  underlying value (`lutealObs.length`) under two names. Also verified, not an oversight to merge.

## If you change engine behavior on purpose

1. Update the relevant test(s) here to match the new expected behavior.
2. Update the doc that owns the behaviour — `../docs/ENGINE_SCIENCE_EXPLAINER.md` for a mechanism,
   the constant's own comment in `engine.js` for a constant — and fix any `../AGENTS.md` tripwire
   the change makes false. A stale doc is worse than no doc.
3. Record it in the commit message or pull request (what was decided, and what was rejected and why).
4. Never write a test count anywhere. Every recorded count drifted (100 / 98 / 96 / 76 against a
   real 107 in July alone). Measure it: `npm test 2>&1 | grep -cE '^ok [0-9]+'`. The only stored
   number is the CI floor `MIN_TESTS`, which may only rise.

> Note: the rest of the project's docs moved into `../docs/` on 2026-07-24. `AGENTS.md`,
> `PRIVACY.md` and this file stayed where they were. Start at `../docs/README.md` for the map.

## Adding new tests

If you add a new edge case while debugging something (the way several of the existing "verified,
not assumed" tests came from this project's debugging sessions), prefer running it against the
real engine via `loadEngine()` and asserting on the **actual observed output**, not output you've
reasoned your way to by reading the code. Several existing tests exist specifically because the
code's behavior turned out to differ from what a careful reading would have predicted (the
gap-guard boundary is the clearest example) — that gap is exactly what this suite is for.
