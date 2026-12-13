# Character variants

Built from the drawings in `design/character/`: faces swapped between poses, plus props in her style.
`../variants-overview.png` shows the first twenty (not the sitting drawings added 2026-11-23). In the
app since 2026-11-23: `src/character/looks.js` says which file is used where; the table below was the
starting point. Not used: `wave-happy-balloon` and `stretch-happy` (a balloon and both arms up read as
a celebration, and a logged day can be the day her period is late).

**Since 2026-11-23** (built in `tools/build_variants.py`): `stretch-yawn` (morning: stretch with
asleep-v1's round mouth), the `*-blink` frames (the open and shy faces with face-content's closed
eyes, everything else unchanged), and the Yalda looks (`hold-happy-pomegranate`, `hold-open-hafez`,
and their sitting and deadpan versions). The pomegranate's first try had a cut side with seeds;
at 112px the seeds read as a little face, so it is a whole fruit with a crown and a leaf.

**Sitting drawings (tap sequence).** On the 3rd tap she sits with the same face (`sit-<face>`), any
held prop set on the ground in front of her (she has no visible hands when sitting) or, for the
flower, tucked into her hair; on the 4th she goes deadpan, still seated (`sit-deadpan[-<prop>]`).
There are no deadpan drawings for the soft, resting or asleep looks: comfort, rest and night days
never go deadpan.

| Variant | Fits Narengi state |
|---|---|
| stand-resting | rest (the missing **resting** face: asleep's closed eyes, soft's smile and blush) |
| sit-resting, hold-resting-book | rest |
| hold-resting-hot-water-bottle | rest. **Hide under decoy**, like Narengi's hot-water bottle |
| sit-open, hold-open-lantern | evening |
| sit-asleep, hold-asleep-cushion | night |
| hold-soft-mug, hold-soft-cushion, sit-soft-mug | comfort |
| hold-happy-notebook, hold-happy-sprout | logged |
| stretch-open, stretch-resting | morning |
| stretch-happy, wave-happy-balloon | bright |
| wave-open, wave-wink | nudge |
| wave-happy-flower | firstDay |
| wave-happy-balloon, wave-wink | welcomeBack |

## How they were made

- Her face and body are taken unchanged from your drawings; only the face area is swapped. Brows, lashes and blush move with the face, so nothing from the old face is left behind.
- Props are new: white shapes with ink outlines and blush accents, with a slight wobble so their edges match her brush lines. Held props sit behind her mittens.
- Every file is traced back into the same format as the originals (1024x1024; white silhouette, blush, ink).

To add more: `python3 design/character/tools/build_variants.py` (see the top of that file). One line per new variant; new props go in `tools/props.py`.
