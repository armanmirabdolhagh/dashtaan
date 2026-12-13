# Faces drawn as features only

the maintainers' faces (2026-11-23), drawn on her FIRST drawing's head (`../character-original.svg`:
tilted, smaller) as ink on a transparent canvas, with no silhouette. They are not whole drawings and
cannot be swapped in as files. `tools/charkit.py`'s `drawn_face(name)` moves their features (brows,
eyes, nose, mouth, blush) onto the round head every look uses, with one fit measured on the eyes of
`face-smile.svg`, and `tools/build_variants.py` puts them on every pose.

| File | Reads as | Used as |
|---|---|---|
| face-smile.svg | a soft smile with brows | the **open** face (replaced `character-open.svg`'s) |
| face-content.svg | eyes closed, a gentle smile | the **resting** face (replaced the one pieced together from asleep + soft-v2) |
| face-unimpressed.svg | neutral, one brow up | the **deadpan** after four taps (replaced `character-after-four-taps.svg`'s) |
| face-shy.svg | blush, a small mouth, slanted brows | **shy**, only on her first logged day: the brows could read as worried on a hard or period day (`test/narengi.test.js` guards it) |

A new face in this format: save it here as `face-<name>.svg`, drawn on the same head, keep the eyes
where `face-smile.svg` has them, and add it to `faces` in `tools/build_variants.py`.
