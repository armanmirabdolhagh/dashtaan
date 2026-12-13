# Character set: the Calendar mascot (Narengi)

Hand-drawn girl in a black coat. **In the app since 2026-11-23.** Which drawing she wears in each
state, and what she turns into when tapped, is `src/character/looks.js` (the one list; the tables
below were the starting point). After changing a drawing or that list, run
`node scripts/build-character-art.mjs`, `node scripts/native-narengi.mjs` and (after a rule change in
`src/narengi.js` or a new look) `node scripts/native-parity-narengi-golden.mjs`; `npm test` fails until
you do. Android then holds its port to the golden in `NarengiGoldenTest.kt`. `character-set-overview.png` shows the base drawings side by side (the sitting drawings
added later are not on it).

## Files

| File | Face / pose | Status | Fits Narengi state |
|---|---|---|---|
| character-open.svg | open, small smile | ready (the everyday face) | nudge, morning, evening |
| character-happy.svg | happy, standing | ready (blush is grey `#d8d8d8`, change to pink) | logged, bright |
| character-wink.svg | wink, standing | ready | nudge, firstDay |
| character-soft-v2.svg | soft, standing | ready (preferred soft) | comfort |
| character-soft-v1.svg | soft, standing | kept for reference; slanted brow reads worried, do NOT use for comfort | - |
| character-asleep-v1.svg | asleep, round "o" mouth | ready | night |
| character-asleep-v2.svg | asleep, bedhead hair | ready; mouth slightly downturned | night (alternate) |
| character-after-four-taps.svg | deadpan, flat mouth, no blush | ready; easter egg after 4 taps. Show it briefly, then return. Skip it on comfort/rest days | tap reaction |
| character-wave.svg | happy + waving | ready | welcomeBack, firstDay |
| character-hold.svg | soft + hands at chest | ready; hands empty, props drawn on top | comfort, rest (mug, hot-water bottle, book) |
| character-stretch.svg | eyes closed + arms up | ready; mouth is neutral, a yawn would read clearer | morning |
| character-sit.svg | soft + sitting | ready | rest, evening |
| character-blanket.svg | open, small smile, sitting wrapped in a blanket | in the app (2026-11-23): first of rest, also comfort. Already seated, so taps only wiggle. Its grey folds are a shade, not blush | rest, comfort |
| character-thinking.svg | eyes up, mitten at the chin | in the app (2026-11-23): nudge. On tap 3 she sits with the open face | nudge |
| character-original.svg | the first drawing | reference only (wistful face) | - |

The open, resting and deadpan faces, and a shy one, are the maintainers' features-only drawings in
`faces/` (2026-11-23), moved onto this head by `tools/charkit.py`; see `faces/README.md`. The
open and after-four-taps files below are kept as the drawings they were, no longer as faces in use.

Colours: white, ink, and tints. A pink tint is blush anywhere; a grey tint is blush on her cheeks
and shade anywhere else (the blanket's folds). Draw new tints that way and the app colours them
right (`scripts/build-character-art.mjs`).

## Technical notes

- All files: 1024x1024, white silhouette + `#141414` ink (+ pink blush on some). The white silhouette doubles as the outline in dark mode.
- Every file lines up: head, hair and boots sit in the same place in each, so swapping whole files does not make her jump. Exceptions by design: sit (legs), stretch/wave/hold (arms), asleep-v2 (messier hair).
- The app draws her full body, 112 px tall, in one frame shared by every drawing (the union of their bounds), so swapping drawings never makes her jump. A head-and-shoulders crop was tried and rejected: it cut every prop away.
- open and after-four-taps: the coat's front edge line is see-through (not white like in the other files). The app uses `variants/character-stand-open.svg` (open face on happy's body) instead of `character-open.svg`, and after-four-taps only as the face of `sit-deadpan`.
- Dark mode: her black hair and coat dissolve into a dark page; the white silhouette does NOT outline her. The app strokes the silhouette in dark mode (`.narengi-fill`, `--narengi-outline`).
- Decoy mode: hold + hot-water bottle must stay hidden under decoy, same rule as Narengi (`NARENGI_DECOY_HIDDEN`).
