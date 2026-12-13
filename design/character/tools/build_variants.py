"""Build the face/pose/prop variants into design/character/variants/.

Run: python3 design/character/tools/build_variants.py
Needs: pip install cairosvg opencv-python-headless numpy pillow
Add a variant by adding one line to VARIANTS; add a prop as a function in props.py."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import charkit as K
import props as P

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'variants')
os.makedirs(OUT, exist_ok=True)

base = {n: K.load(n) for n in ['open', 'happy', 'wink', 'soft-v2', 'asleep-v1', 'hold', 'sit', 'wave', 'stretch']}
# open, resting and deadpan are the maintainers' features-only faces (design/character/faces/, 2026-11-23),
# moved onto the round head by charkit.drawn_face; they replaced character-open's face, the resting
# face pieced together from asleep + soft-v2, and after-four-taps' face. shy is new.
faces = {'open': K.drawn_face('smile'), 'happy': base['happy'], 'wink': base['wink'], 'soft': base['soft-v2'],
         'asleep': base['asleep-v1'], 'resting': K.drawn_face('content'), 'deadpan': K.drawn_face('unimpressed'),
         'shy': K.drawn_face('shy'),
         # blink frames: the same face with face-content's closed eyes (src/character/looks.js BLINK_LOOKS)
         'open-blink': K.drawn_face('smile', eyes_from='content'), 'shy-blink': K.drawn_face('shy', eyes_from='content')}


HELD_SCALE = 1.2


def held(pose_face, prop, scale=HELD_SCALE):
    return K.add_prop(pose_face, prop, keep_from=base['hold'], keep_box=K.HOLD_HANDS_BOX, scale=scale)


# Where a held prop goes when she sits: on the ground in front of her coat (she has no visible hands
# when sitting, so a prop in her lap would float). Bottom-centre of each prop as held, in 1024 space.
GROUND = (455, 932)
HELD_BOTTOM = {'mug_held': 680, 'cushion': 696, 'hot_water_bottle': 684, 'book_open': 690,
               'lantern': 810, 'notebook': 688, 'sprout_pot': 684, 'pomegranate': 700}


def on_ground(sitting, prop_name, scale=1.1):
    gx, gy = GROUND
    body = f'<g transform="translate({gx - 556} {gy - HELD_BOTTOM[prop_name]})">{getattr(P, prop_name)()}</g>'
    return K.add_prop(sitting, body, scale=scale, anchor=GROUND)


def pose(name, face):
    return K.with_face(base[name], faces[face])


VARIANTS = {
    'stand-resting': faces['resting'],   # drawn faces come on happy's body (its coat edge is white)
    'stand-open': faces['open'],
    'stand-shy': faces['shy'],
    # morning: the stretch with asleep-v1's face (closed eyes, a round "o" mouth) reads as a yawn
    'stretch-yawn': K.with_face(base['stretch'], faces['asleep']),
    # blink frames, shown for a moment by NarengiMascot.jsx
    'stand-open-blink': faces['open-blink'],
    'wave-open-blink': pose('wave', 'open-blink'),
    'stretch-open-blink': pose('stretch', 'open-blink'),
    'hold-open-lantern-blink': held(pose('hold', 'open-blink'), P.lantern(), scale=1.0),
    'stand-shy-blink': faces['shy-blink'],
    # Yalda (30 Azar): a pomegranate by day, Hafez by evening and night; set down when she sits
    'hold-happy-pomegranate': held(pose('hold', 'happy'), P.pomegranate()),
    'hold-open-hafez': held(pose('hold', 'open'), P.book_open()),
    'sit-happy-pomegranate': on_ground(pose('sit', 'happy'), 'pomegranate'),
    'sit-deadpan-pomegranate': on_ground(pose('sit', 'deadpan'), 'pomegranate'),
    'sit-open-hafez': on_ground(pose('sit', 'open'), 'book_open'),
    'sit-deadpan-hafez': on_ground(pose('sit', 'deadpan'), 'book_open'),
    'sit-open': pose('sit', 'open'),
    'sit-resting': pose('sit', 'resting'),
    'sit-asleep': pose('sit', 'asleep'),
    'hold-soft-mug': held(pose('hold', 'soft'), P.mug_held()),
    'hold-soft-cushion': held(pose('hold', 'soft'), P.cushion()),
    'hold-resting-hot-water-bottle': held(pose('hold', 'resting'), P.hot_water_bottle()),
    'hold-resting-book': held(pose('hold', 'resting'), P.book_open()),
    'hold-open-lantern': held(pose('hold', 'open'), P.lantern(), scale=1.0),
    'hold-happy-notebook': held(pose('hold', 'happy'), P.notebook()),
    'hold-happy-sprout': held(pose('hold', 'happy'), P.sprout_pot()),
    'hold-asleep-cushion': held(pose('hold', 'asleep'), P.cushion()),
    'wave-open': pose('wave', 'open'),
    'wave-wink': pose('wave', 'wink'),
    'wave-happy-flower': K.add_prop(base['wave'], P.flower()),
    'wave-happy-balloon': K.add_prop(base['wave'], P.balloon()),
    'stretch-open': pose('stretch', 'open'),
    'stretch-happy': pose('stretch', 'happy'),
    'stretch-resting': pose('stretch', 'resting'),
    # Tap-only: she sits on the 3rd tap (same face as her look for the day, props set down) and goes
    # deadpan on the 4th. The app maps each daily look to these (src/character/looks.js).
    'sit-happy': pose('sit', 'happy'),
    'sit-wink': pose('sit', 'wink'),
    'sit-shy': pose('sit', 'shy'),
    'sit-deadpan': pose('sit', 'deadpan'),
    'sit-soft-mug': on_ground(pose('sit', 'soft'), 'mug_held'),
    'sit-soft-cushion': on_ground(pose('sit', 'soft'), 'cushion'),
    'sit-asleep-cushion': on_ground(pose('sit', 'asleep'), 'cushion'),
    'sit-resting-book': on_ground(pose('sit', 'resting'), 'book_open'),
    'sit-resting-hot-water-bottle': on_ground(pose('sit', 'resting'), 'hot_water_bottle'),
    'sit-open-lantern': on_ground(pose('sit', 'open'), 'lantern', scale=1.0),
    'sit-happy-notebook': on_ground(pose('sit', 'happy'), 'notebook'),
    'sit-happy-sprout': on_ground(pose('sit', 'happy'), 'sprout_pot'),
    'sit-happy-flower': K.add_prop(pose('sit', 'happy'), P.flower_in_hair()),
    'sit-deadpan-lantern': on_ground(pose('sit', 'deadpan'), 'lantern', scale=1.0),
    'sit-deadpan-notebook': on_ground(pose('sit', 'deadpan'), 'notebook'),
    'sit-deadpan-sprout': on_ground(pose('sit', 'deadpan'), 'sprout_pot'),
    'sit-deadpan-flower': K.add_prop(pose('sit', 'deadpan'), P.flower_in_hair()),
}

for name, labels in VARIANTS.items():
    with open(f'{OUT}/character-{name}.svg', 'w') as f:
        f.write(K.to_svg(labels))
print(len(VARIANTS), 'variants written')
