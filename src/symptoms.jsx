// Symptom/energy/mucus catalogs (UI data, contains JSX icons) + poolSymptoms helper.
import { canonSym } from './engine.js';
import { DRSP_ID_TO_N } from './drsp.jsx';
import { t } from './i18n.js';

/* Mood / energy levels */
const ENERGY_LEVELS=[
  {v:1,labelKey:'energy.level.1'},
  {v:2,labelKey:'energy.level.2'},
  {v:3,labelKey:'energy.level.3'},
  {v:4,labelKey:'energy.level.4'},
  {v:5,labelKey:'energy.level.5'},
];

/* Symptom definitions */
const SYMPTOMS_PERIOD=[
  {id:'cramps',labelKey:'symptom.label.cramps',emoji:'⚡'},
  {id:'bloating',labelKey:'symptom.label.bloating',emoji:'○'},
  {id:'fatigue',labelKey:'symptom.label.fatigue',emoji:'◡'},
  {id:'headache',labelKey:'symptom.label.headache',emoji:'△'},
  {id:'backache',labelKey:'symptom.label.backache',emoji:'↕'},
  {id:'nausea',labelKey:'symptom.label.nausea',emoji:'~'},
  {id:'breast_tender',labelKey:'symptom.label.breast_tender',emoji:'◉'},
  // dyschezia (added 2026-08-30) — painful defecation DURING menses. In SYMPTOMS_PERIOD and
  // deliberately in no other catalog: the clinical variable is specifically the menstrual one
  // (the pelvic-pain network's MenstrualDyschezia, WERF/Nnoaham 2012 aOR 3.09-3.61), so a chip
  // offered on non-bleed days would collect a DIFFERENT variable under the same id and quietly
  // corrupt the signal. The period catalog IS the gate — no extra conditional needed.
  // Distinct from the existing `digestive` chip on purpose: that one is general GI upset, this is
  // pain on defecation, and the network treats them as different evidence.
  {id:'dyschezia',labelKey:'symptom.label.dyschezia',emoji:'◑'},
  // dysuria (added 2026-09-24) — pain passing urine DURING menses. Same placement rule and reason as
  // dyschezia above: NICE NG73 §1.3 names "period-related or cyclical urinary symptoms, in particular
  // ... pain passing urine" as a reason to suspect endometriosis, so the variable is the menstrual
  // one. On other days the same id would mostly collect urinary-tract infections instead.
  {id:'dysuria',labelKey:'symptom.label.dysuria',emoji:'◒'},
];
const MUCUS_TYPES = [
  { id: 'dry', labelKey:'mucus.type.dry', icon: '🍂', descKey:'mucus.desc.dry' },
  // «حسِ نم» (2026-12-05, worklist item 9): Sensiplan's `f`, felt but nothing seen. Its place in this
  // array IS its rung on the ladder (the picker, the chart lane, engine.js MUCUS_GRADE).
  { id: 'moist', labelKey:'mucus.type.moist', icon: '💧', descKey:'mucus.desc.moist' },
  { id: 'sticky', labelKey:'mucus.type.sticky', icon: '🍚', descKey:'mucus.desc.sticky' },
  { id: 'creamy', labelKey:'mucus.type.creamy', icon: '🧴', descKey:'mucus.desc.creamy' },
  { id: 'eggwhite', labelKey:'mucus.type.eggwhite', icon: '🥚', descKey:'mucus.desc.eggwhite' }
];
const SYMPTOMS_PMS=[
  {id:'mood_swings',labelKey:'symptom.label.mood_swings',emoji:'↕'},
  {id:'irritability',labelKey:'symptom.label.irritability',emoji:'!'},
  {id:'anxiety',labelKey:'symptom.label.anxiety',emoji:'◌'},
  {id:'depression',labelKey:'symptom.label.depression',emoji:'▽'},
  {id:'bloating',labelKey:'symptom.label.bloating',emoji:'○'},
  {id:'breast_tender',labelKey:'symptom.label.breast_tender',emoji:'◉'},
  {id:'food_craving',labelKey:'symptom.label.food_craving',emoji:'◆'},
  {id:'insomnia',labelKey:'symptom.label.insomnia',emoji:'◐'},
  {id:'fatigue',labelKey:'symptom.label.fatigue',emoji:'◡'},
  {id:'acne',labelKey:'symptom.label.acne',emoji:'·'},
];
// Post-menstrual symptoms: things that linger / appear AFTER bleeding ends. Clinically
// useful for irregular cycles (e.g. mittelschmerz-type mid-cycle pain). ids are prefixed
// `pp_` so their sympLevels entries never collide with period/PMS ids that share a name.
const SYMPTOMS_POSTPERIOD=[
  {id:'pp_cramps',labelKey:'symptom.label.pp_cramps',emoji:'⚡'},
  {id:'pp_stomach',labelKey:'symptom.label.pp_stomach',emoji:'◍'},
  {id:'pp_pelvic_heavy',labelKey:'symptom.label.pp_pelvic_heavy',emoji:'▼'},
  {id:'pp_bloating',labelKey:'symptom.label.pp_bloating',emoji:'○'},
  {id:'pp_digestive',labelKey:'symptom.label.pp_digestive',emoji:'≈'},
  {id:'pp_fatigue',labelKey:'symptom.label.pp_fatigue',emoji:'◡'},
  {id:'pp_headache',labelKey:'symptom.label.pp_headache',emoji:'△'},
  {id:'pp_backache',labelKey:'symptom.label.pp_backache',emoji:'↕'},
  {id:'pp_breast_tender',labelKey:'symptom.label.pp_breast_tender',emoji:'◉'},
  {id:'pp_dizziness',labelKey:'symptom.label.pp_dizziness',emoji:'◔'},
  {id:'pp_brainfog',labelKey:'symptom.label.pp_brainfog',emoji:'◌'},
  {id:'pp_mood',labelKey:'symptom.label.pp_mood',emoji:'~'},
];
// Unified symptom catalog — one deduplicated list the user logs from, with NO forced
// period/PMS/post pre-classification. The app decides whether a symptom is a premenstrual
// pattern later, from real bleed dates (see analyze()'s symptomPatterns). The legacy
// SYMPTOMS_PERIOD/PMS/POSTPERIOD lists are kept only for labelling old logged ids.
// Each symptom carries a rational line `icon` (SVG path JSX) rendered through the shared <I/>
// component, so it inherits the brand stroke system automatically: 1.5 weight, square caps,
// miter joins, currentColor — no rounded/organic shapes. `emoji` is kept as a fallback glyph.
// Icons are original, authored in the brand style (Tabler-style line vocabulary, not copied).
// Icons of the ids drawn in the design 2026-10-16 Symptoms frame are the frame's own, kept in its
// coordinates and mapped onto the 24 grid by the <g> in each (scale 1.7, the frame's 1px line).
const SYMPTOMS=[
  {id:'cramps',labelKey:'symptom.label.cramps',icon:<g strokeWidth="1"><path d="M13 3l-7 10h5l-1 8 7-11h-5z"/></g>},
  {id:'stomach',labelKey:'symptom.label.stomach',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-96.12 -399.12)"><path d="M96.75 400.75C96.75 401.302 96.3023 401.75 95.75 401.75C95.1977 401.75 94.75 401.302 94.75 400.75C94.75 400.198 95.1977 399.75 95.75 399.75C96.3023 399.75 96.75 400.198 96.75 400.75Z" stroke="currentColor"/><path d="M101.995 399.123C101.995 402.366 99.3659 404.995 96.1226 404.995C92.8792 404.995 90.25 402.366 90.25 399.123C90.25 395.879 92.8792 393.25 96.1226 393.25C99.3659 393.25 101.995 395.879 101.995 399.123Z" stroke="currentColor"/></g></>},
  {id:'pelvic_heavy',labelKey:'symptom.label.pelvic_heavy',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-194.00 -399.02)"><path d="M200.25 399.25C200.25 402.769 196.75 405.25 194.123 401.123C191.75 405.25 187.75 402.75 187.75 399.75C187.75 395.25 190.603 394.75 194.123 394.75C197.642 394.75 200.25 395.731 200.25 399.25Z" stroke="currentColor"/></g></>},
  {id:'bloating',labelKey:'symptom.label.bloating',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-290.75 -483.75)"><path d="M292.75 480.75C292.75 480.22 292.539 479.711 292.164 479.336C291.789 478.961 291.28 478.75 290.75 478.75" stroke="currentColor"/><path d="M286.75 480.55C286.75 479.277 287.224 478.056 288.068 477.156C288.912 476.256 290.057 475.75 291.25 475.75C292.443 475.75 293.588 476.256 294.432 477.156C295.276 478.056 295.75 479.277 295.75 480.55C295.75 484.526 293.735 487.75 291.25 487.75C288.765 487.75 286.75 484.526 286.75 480.55Z" stroke="currentColor"/><path d="M290.75 487.75V488.55C290.75 488.974 290.599 489.381 290.332 489.681C290.064 489.981 289.7 490.15 289.321 490.15H287.179C286.8 490.15 286.436 490.319 286.168 490.619C285.901 490.919 285.75 491.326 285.75 491.75" stroke="currentColor"/></g></>},
  {id:'digestive',labelKey:'symptom.label.digestive',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-192.75 -543.75)"><path d="M186 542.25C186 543.642 186.237 544.978 186.659 545.962C187.081 546.947 187.653 547.5 188.25 547.5C188.847 547.5 189.419 546.947 189.841 545.962C190.263 544.978 190.5 543.642 190.5 542.25C190.5 540.858 190.263 539.522 189.841 538.538C189.419 537.553 188.847 537 188.25 537C187.653 537 187.081 537.553 186.659 538.538C186.237 539.522 186 540.858 186 542.25Z" stroke="currentColor"/><path d="M199.5 542.25C199.5 539.351 198.493 537 197.25 537" stroke="currentColor"/><path d="M188.25 537H197.25" stroke="currentColor"/><path d="M199.5 542.25V549.75L197.25 549L195 550.5L192.75 548.25L190.5 549.75V542.25" stroke="currentColor"/><path d="M188.25 542.25H188.258" stroke="currentColor"/></g></>},
  {id:'nausea',labelKey:'symptom.label.nausea',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-96.12 -357.12)"><path d="M94.6055 359.247C95.0269 358.789 96.4262 358.336 97.3366 359.247" stroke="currentColor"/><path d="M101.995 357.123C101.995 360.366 99.3659 362.995 96.1226 362.995C92.8792 362.995 90.25 360.366 90.25 357.123C90.25 353.879 92.8792 351.25 96.1226 351.25C99.3659 351.25 101.995 353.879 101.995 357.123Z" stroke="currentColor"/><circle cx="93.998" cy="355.605" r="0.60691" fill="currentColor"/><circle cx="98.2466" cy="355.605" r="0.60691" fill="currentColor"/></g></>},
  {id:'backache',labelKey:'symptom.label.backache',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-93.25 -441.75)"><path d="M96.75 434.75C96.75 435.015 96.8554 435.27 97.0429 435.457C97.2304 435.645 97.4848 435.75 97.75 435.75C98.0152 435.75 98.2696 435.645 98.4571 435.457C98.6446 435.27 98.75 435.015 98.75 434.75C98.75 434.485 98.6446 434.23 98.4571 434.043C98.2696 433.855 98.0152 433.75 97.75 433.75C97.4848 433.75 97.2304 433.855 97.0429 434.043C96.8554 434.23 96.75 434.485 96.75 434.75Z" stroke="currentColor"/><path d="M86.75 449.75L91.75 449.25L92.75 447.25" stroke="currentColor"/><path d="M99.75 449.75V444.75H94.25L96.75 438.25L91.25 439.25L92.75 441.25" stroke="currentColor"/></g></>},
  {id:'headache',labelKey:'symptom.label.headache',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-291.12 -399.12)"><path d="M296.995 399.123C296.995 402.366 294.366 404.995 291.123 404.995C287.879 404.995 285.25 402.366 285.25 399.123C285.25 395.879 287.879 393.25 291.123 393.25C294.366 393.25 296.995 395.879 296.995 399.123Z" stroke="currentColor"/><circle cx="288.998" cy="397.605" r="0.60691" fill="currentColor"/><circle cx="293.247" cy="397.605" r="0.60691" fill="currentColor"/></g></>},
  {id:'dizziness',labelKey:'symptom.label.dizziness',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-290.75 -440.75)"><path d="M290 434.75C290 434.949 290.079 435.14 290.22 435.28C290.36 435.421 290.551 435.5 290.75 435.5C290.949 435.5 291.14 435.421 291.28 435.28C291.421 435.14 291.5 434.949 291.5 434.75C291.5 434.551 291.421 434.36 291.28 434.22C291.14 434.079 290.949 434 290.75 434C290.551 434 290.36 434.079 290.22 434.22C290.079 434.36 290 434.551 290 434.75Z" stroke="currentColor"/><path d="M286.625 447.5L289.25 443.75" stroke="currentColor"/><path d="M285.5 440L290.75 438.5" stroke="currentColor"/><path d="M293.75 447.5L290.75 442.25V438.5L296 435.5" stroke="currentColor"/></g></>},
  {id:'breast_tender',labelKey:'symptom.label.breast_tender',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-194.75 -355.75)"><path d="M200.75 355.75C200.75 359.064 198.064 361.75 194.75 361.75C191.436 361.75 188.75 359.064 188.75 355.75C188.75 352.436 191.436 349.75 194.75 349.75C198.064 349.75 200.75 352.436 200.75 355.75Z" stroke="currentColor"/><path d="M196.35 355.55C196.35 356.544 195.544 357.35 194.55 357.35C193.556 357.35 192.75 356.544 192.75 355.55C192.75 354.556 193.556 353.75 194.55 353.75C195.544 353.75 196.35 354.556 196.35 355.55Z" stroke="currentColor"/></g></>},
  {id:'fatigue',labelKey:'symptom.label.fatigue',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-292.13 -214.58)"><path d="M293.342 219.412H289.201C286.44 219.412 285.75 218.722 285.75 215.962V213.201C285.75 210.44 286.44 209.75 289.201 209.75H293.342C296.103 209.75 296.793 210.44 296.793 213.201V215.962C296.793 218.722 296.103 219.412 293.342 219.412Z" stroke="currentColor"/><path d="M297.483 212.856C298.518 212.856 298.518 213.201 298.518 213.891V215.271C298.518 215.961 298.518 216.307 297.483 216.307" stroke="currentColor"/><path d="M288.769 212.769V216.393" stroke="currentColor"/></g></>},
  {id:'leg_weakness',labelKey:'symptom.label.leg_weakness',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-193.75 -441.75)"><path d="M193.75 435.083C193.75 435.304 193.838 435.516 193.994 435.673C194.15 435.829 194.362 435.917 194.583 435.917C194.804 435.917 195.016 435.829 195.173 435.673C195.329 435.516 195.417 435.304 195.417 435.083C195.417 434.862 195.329 434.65 195.173 434.494C195.016 434.338 194.804 434.25 194.583 434.25C194.362 434.25 194.15 434.338 193.994 434.494C193.838 434.65 193.75 434.862 193.75 435.083Z" stroke="currentColor"/><path d="M189.583 449.25L192.083 445.917" stroke="currentColor"/><path d="M197.083 449.25L195.417 445.917L192.917 443.417L193.75 438.417" stroke="currentColor"/><path d="M188.75 441.75L190.417 439.25L193.75 438.417L196.25 440.917L198.75 441.75" stroke="currentColor"/></g></>},
  {id:'insomnia',labelKey:'symptom.label.insomnia',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-97.25 -258.25)"><path d="M92.75 251.75H96.75L92.75 256.75H96.75" stroke="currentColor"/><path d="M96.75 259.75H101.75L96.75 264.75H101.75" stroke="currentColor"/></g></>},
  {id:'acne',labelKey:'symptom.label.acne',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-291.75 -355.75)"><path d="M297.75 355.75C297.75 359.064 295.064 361.75 291.75 361.75C288.436 361.75 285.75 359.064 285.75 355.75C285.75 352.436 288.436 349.75 291.75 349.75C295.064 349.75 297.75 352.436 297.75 355.75Z" stroke="currentColor"/><path d="M290.25 354.75C290.526 354.75 290.75 354.526 290.75 354.25C290.75 353.974 290.526 353.75 290.25 353.75C289.974 353.75 289.75 353.974 289.75 354.25C289.75 354.526 289.974 354.75 290.25 354.75Z" fill="currentColor"/><path d="M291.25 358.75C292.078 358.75 292.75 358.078 292.75 357.25C292.75 356.422 292.078 355.75 291.25 355.75C290.422 355.75 289.75 356.422 289.75 357.25C289.75 358.078 290.422 358.75 291.25 358.75Z" fill="currentColor"/><circle cx="293.75" cy="354.75" r="1" fill="currentColor"/></g></>},
  {id:'food_craving',labelKey:'symptom.label.food_craving',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-194.25 -257.25)"><path d="M194.673 255.558L197.212 251.75" stroke="currentColor"/><path d="M195.942 255.981L198.904 253.442" stroke="currentColor"/><path d="M194.25 262.75C195.709 262.75 197.108 262.171 198.139 261.139C198.933 260.345 199.459 259.334 199.659 258.245C199.759 257.701 199.302 257.25 198.75 257.25H189.75C189.198 257.25 188.741 257.701 188.841 258.245C189.041 259.334 189.567 260.345 190.361 261.139C190.872 261.65 191.478 262.055 192.145 262.331C192.813 262.608 193.528 262.75 194.25 262.75ZM194.25 262.75L194.25 262.75Z" stroke="currentColor"/></g></>},
  {id:'mood_swings',labelKey:'symptom.label.mood_swings',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-194.25 -214.82)"><path d="M187.75 214.893H189.94C190.032 214.892 190.122 214.866 190.202 214.819C190.281 214.771 190.346 214.704 190.39 214.623L192.19 211.023C192.234 210.933 192.305 210.859 192.393 210.811C192.48 210.763 192.581 210.742 192.68 210.753C192.779 210.759 192.874 210.797 192.951 210.859C193.028 210.922 193.083 211.007 193.11 211.103L195.34 218.523C195.369 218.623 195.429 218.712 195.512 218.777C195.595 218.841 195.695 218.878 195.8 218.883C195.898 218.879 195.993 218.847 196.073 218.79C196.153 218.733 196.215 218.654 196.25 218.563L197.62 215.213C197.658 215.119 197.723 215.038 197.806 214.981C197.89 214.924 197.989 214.893 198.09 214.893H200.75" stroke="currentColor"/></g></>},
  {id:'irritability',labelKey:'symptom.label.irritability',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-291.25 -257.25)"><path d="M287 255.125V255.833C287 256.397 287.224 256.937 287.622 257.336C288.021 257.734 288.561 257.958 289.125 257.958H289.833" stroke="currentColor"/><path d="M295.5 254.417V257.958C295.5 258.522 295.276 259.062 294.877 259.461C294.479 259.859 293.938 260.083 293.375 260.083H292.667" stroke="currentColor"/><path d="M289.833 263.625V252.292C289.833 251.916 289.983 251.556 290.248 251.29C290.514 251.024 290.874 250.875 291.25 250.875C291.626 250.875 291.986 251.024 292.252 251.29C292.518 251.556 292.667 251.916 292.667 252.292V263.625" stroke="currentColor"/><path d="M287.708 263.625H294.792" stroke="currentColor"/></g></>},
  {id:'anxiety',labelKey:'symptom.label.anxiety',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-291.25 -300.25)"><path d="M294.25 299.75L291.25 304.75" stroke="currentColor"/><path d="M297.25 304.75C297.662 303.762 297.823 302.688 297.72 301.623C297.616 300.558 297.252 299.535 296.658 298.644C296.065 297.754 295.261 297.024 294.317 296.519C293.374 296.014 292.32 295.75 291.25 295.75C290.18 295.75 289.126 296.014 288.183 296.519C287.239 297.024 286.435 297.754 285.842 298.644C285.248 299.535 284.884 300.558 284.78 301.623C284.677 302.688 284.838 303.762 285.25 304.75H297.25Z" stroke="currentColor"/></g></>},
  {id:'depression',labelKey:'symptom.label.depression',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-96.25 -214.25)"><path d="M93.875 212.667H93.8829" stroke="currentColor"/><path d="M98.625 212.667H98.6329" stroke="currentColor"/><path d="M94.271 216.823C94.529 216.559 94.8369 216.35 95.1768 216.207C95.5166 216.065 95.8815 215.991 96.2502 215.991C96.6188 215.991 96.9837 216.065 97.3236 216.207C97.6634 216.35 97.9713 216.559 98.2293 216.823" stroke="currentColor"/><path d="M100.656 218.688C100.44 218.91 100.294 219.191 100.236 219.495C100.178 219.8 100.211 220.114 100.33 220.4C100.449 220.686 100.65 220.931 100.907 221.104C101.164 221.278 101.466 221.372 101.775 221.375C102.085 221.378 102.389 221.29 102.65 221.122C102.91 220.955 103.116 220.714 103.241 220.43C103.366 220.147 103.405 219.833 103.353 219.528C103.301 219.222 103.161 218.938 102.95 218.712L101.792 217.417L100.656 218.688Z" stroke="currentColor"/><path d="M103.268 215.451C103.338 215.054 103.374 214.653 103.375 214.25C103.375 212.841 102.957 211.463 102.174 210.292C101.391 209.12 100.279 208.207 98.9766 207.667C97.6747 207.128 96.2421 206.987 94.86 207.262C93.4779 207.537 92.2083 208.215 91.2119 209.212C90.2154 210.208 89.5368 211.478 89.2619 212.86C88.987 214.242 89.1281 215.675 89.6674 216.977C90.2066 218.279 91.1199 219.391 92.2916 220.174C93.4633 220.957 94.8408 221.375 96.25 221.375C96.7963 221.375 97.3267 221.315 97.8333 221.199" stroke="currentColor"/></g></>},
  {id:'brainfog',labelKey:'symptom.label.brainfog',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-194.75 -300.25)"><path d="M191.01 304.747C189.21 304.747 187.75 303.358 187.75 301.645C187.75 299.932 189.21 298.543 191.01 298.543C191.285 297.323 192.266 296.328 193.582 295.931C194.898 295.535 196.352 295.798 197.393 296.623C198.435 297.447 198.907 298.704 198.632 299.924H199.325C200.664 299.924 201.75 301.004 201.75 302.337C201.75 303.67 200.664 304.75 199.324 304.75H191.01" stroke="currentColor"/></g></>},
  // Mid-cycle ovulation pain (mittelschmerz): follicle + one-sided spark. Logged like any symptom,
  // but intentionally EXCLUDED from the premenstrual/recurring classifier (see SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER).
  {id:'ovulation_pain',labelKey:'symptom.label.ovulation_pain',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-193.75 -483.75)"><path d="M190.75 480.75C190.75 481.546 191.066 482.309 191.629 482.871C192.191 483.434 192.954 483.75 193.75 483.75C194.546 483.75 195.309 483.434 195.871 482.871C196.434 482.309 196.75 481.546 196.75 480.75C196.75 479.954 196.434 479.191 195.871 478.629C195.309 478.066 194.546 477.75 193.75 477.75C192.954 477.75 192.191 478.066 191.629 478.629C191.066 479.191 190.75 479.954 190.75 480.75Z" stroke="currentColor"/><path d="M187.75 486.75C187.75 487.546 188.066 488.309 188.629 488.871C189.191 489.434 189.954 489.75 190.75 489.75C191.546 489.75 192.309 489.434 192.871 488.871C193.434 488.309 193.75 487.546 193.75 486.75C193.75 485.954 193.434 485.191 192.871 484.629C192.309 484.066 191.546 483.75 190.75 483.75C189.954 483.75 189.191 484.066 188.629 484.629C188.066 485.191 187.75 485.954 187.75 486.75Z" stroke="currentColor"/><path d="M193.75 486.75C193.75 487.546 194.066 488.309 194.629 488.871C195.191 489.434 195.954 489.75 196.75 489.75C197.546 489.75 198.309 489.434 198.871 488.871C199.434 488.309 199.75 487.546 199.75 486.75C199.75 485.954 199.434 485.191 198.871 484.629C198.309 484.066 197.546 483.75 196.75 483.75C195.954 483.75 195.191 484.066 194.629 484.629C194.066 485.191 193.75 485.954 193.75 486.75Z" stroke="currentColor"/></g></>},
  // Sudden heat / hot flash: rising heat waves over a baseline. Runs through the classifier; a
  // non-premenstrual pattern triggers a gentle Insights note (see hotFlashNote in analyze()).
  {id:'hot_flash',labelKey:'symptom.label.hot_flash',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-97.75 -300.75)"><path d="M104.25 307.25C104.25 307.25 100.25 305.25 100.25 302.25H95.25C95.25 305.25 91.25 307.25 91.25 307.25" stroke="currentColor"/><path d="M101.25 299.25C101.78 299.25 102.289 299.039 102.664 298.664C103.039 298.289 103.25 297.78 103.25 297.25C103.25 296.72 103.039 296.211 102.664 295.836C102.289 295.461 101.78 295.25 101.25 295.25C100.8 295.25 100.363 295.401 100.01 295.68C99.8075 295.252 99.4876 294.89 99.0875 294.637C98.6874 294.383 98.2236 294.249 97.75 294.249C97.2764 294.249 96.8126 294.383 96.4125 294.637C96.0124 294.89 95.6925 295.252 95.49 295.68C95.1368 295.401 94.6999 295.25 94.25 295.25C93.7196 295.25 93.2109 295.461 92.8358 295.836C92.4607 296.211 92.25 296.72 92.25 297.25C92.25 297.78 92.4607 298.289 92.8358 298.664C93.2109 299.039 93.7196 299.25 94.25 299.25" stroke="currentColor"/><path d="M96.25 298.25V302.25" stroke="currentColor"/><path d="M99.25 298.25V302.25" stroke="currentColor"/></g></>},
  // Vulvovaginal trio (added 2026-08-17, a deliberate product decision). Dashtan had 22 symptoms and NOT ONE
  // vulvovaginal entry — every chip was systemic, pain or mood. The three ship TOGETHER on
  // purpose: burning alone is uninterpretable, because the differential a user would actually
  // take to a clinician (candidiasis / bacterial vaginosis / atrophic change / contact
  // dermatitis) turns on the COMBINATION of burning, itching and dryness, not on any one of
  // them. Adding only «suzesh» would produce a field that is logged but cannot be read.
  //
  // Deliberately absent from DEFAULT_ENABLED_SYMPTOMS below, which means they never surface in
  // the FAST LOG's suggested chips (FastLog.jsx's topSymptomIds falls back to that list). Note
  // what this does NOT mean: `enabledSymptoms` defaults to null = "show all", so in DayEditor
  // these three are available to everyone from day one — they simply sit behind «بیشتر» like
  // hot_flash and ovulation_pain, rather than being pushed at a first-time user next to «cramps».
  // High clinical value, low any-given-day prevalence: discoverable, not promoted.
  //
  // All three are excluded from the premenstrual/recurring symptomPatterns classifier and get
  // their OWN phase-clustering detector instead — see engine.js's vaginalSymptomNote block for
  // why the existing two-verdict taxonomy would actively mislabel them.
  //
  // ICONS, redrawn 2026-08-17 after the maintainers sent a screenshot of the shipped versions. The first
  // set was drawn blind and rendered badly at the 15px the chips actually use: the flame was a
  // small blob floating in the upper half of the 24-box, the itch glyph (circle + 3 radiating
  // ticks) read as a SUN, and the dryness glyph's slash overshot its droplet so the pair read as
  // «Ø» — an empty-set/prohibited sign, which in a symptom list looks like a disabled control.
  // Redrawn against a rendered sheet at both 15px and 52px, next to their real neighbours. Three
  // rules came out of that and constrain any future edit here:
  //   1. Fill the box. Every legible icon in this catalog spans roughly y=3..21; a shape that
  //      stops at y=15 reads as debris at chip size, however correct it looks zoomed in.
  //   2. Burning must not read as a droplet, because DRYNESS is the droplet. The baseline under
  //      the flame is what enforces that at 15px — it also deliberately echoes hot_flash's own
  //      baseline, so the two heat symptoms read as a family.
  //   3. Straight parallel strokes read as TEXT, not as an icon («|||» / «///»). The scratch marks
  //      are curved and unequal in length for exactly that reason.
  // The three vaginal-symptom icons come from the 2026-10-16 Symptoms frame (see SYMPTOMS' header).
  {id:'vaginal_burning',labelKey:'symptom.label.vaginal_burning',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-291.25 -586.25)"><path d="M286.25 586.25H284.75" stroke="currentColor"/><path d="M287.71 582.71L286.65 581.65" stroke="currentColor"/><path d="M287.71 589.79L286.65 590.85" stroke="currentColor"/><path d="M296.25 586.25H297.75" stroke="currentColor"/><path d="M294.79 589.79L295.85 590.85" stroke="currentColor"/><path d="M291.25 591.25V592.75" stroke="currentColor"/><path d="M294.79 582.71L295.85 581.65" stroke="currentColor"/><path d="M291.25 581.25V579.75" stroke="currentColor"/></g></>},
  {id:'vaginal_itching',labelKey:'symptom.label.vaginal_itching',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-193.15 -586.58)"><path d="M195.376 578.75L189.246 583.071" stroke="currentColor"/><path d="M196.213 584.277L190.083 588.598" stroke="currentColor"/><path d="M197.05 589.804L190.511 594.413" stroke="currentColor"/></g></>},
  {id:'vaginal_dryness',labelKey:'symptom.label.vaginal_dryness',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-96.31 -585.75)"><path d="M101.88 581.75L90.75 591.75" stroke="currentColor"/><path d="M96.1204 579.876C95.8982 579.708 95.5896 579.708 95.3673 579.876C94.1945 580.746 90.7316 583.584 90.7501 586.89C90.7501 589.566 92.9908 591.75 95.75 591.75C98.5093 591.75 100.75 589.572 100.75 586.896C100.756 583.638 97.2871 580.752 96.1204 579.876Z" stroke="currentColor"/></g></>},
  // dyspareunia (added 2026-08-30) — deep pelvic pain during sex. In the GENERAL catalog, always
  // available, a deliberate product decision: gating it on "sex logged today" was the first proposal and
  // was wrong twice over. She may notice it on a day she didn't log sex, and sex logging is
  // optional and privacy-sensitive — so the gate would have hidden a clinically important symptom
  // from precisely the users most protective of their data.
  //
  // ⚠️ SECURITY: this id is DECOY-STRIPPED (see DECOY_STRIPPED_SYMPTOM_IDS in App.jsx). A chip
  // meaning "pain during sex" reveals sexual activity by implication, which is the exact thing
  // stripping `sex` from displayDays exists to prevent — and symptoms are not otherwise stripped.
  // Do not add it to any catalog without keeping that strip in place.
  {id:'dyspareunia',labelKey:'symptom.label.dyspareunia',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-95.75 -543.75)"><path d="M96.1115 548.889C95.9132 548.959 95.5865 548.959 95.3882 548.889C93.6965 548.312 89.9165 545.903 89.9165 541.819C89.9165 540.017 91.369 538.558 93.1598 538.558C94.2215 538.558 95.1607 539.072 95.7498 539.865C96.339 539.072 97.284 538.558 98.3398 538.558C100.131 538.558 101.583 540.017 101.583 541.819C101.583 545.903 97.8032 548.312 96.1115 548.889Z" stroke="currentColor"/></g></>},
  // Pelvic-floor trio (added 2026-08-30, audit item C4) — three of the four evidence nodes in the
  // pelvic-floor network, none of which Dashtan collected. All three are plain yes/no.
  //
  // IN THE GENERAL CATALOG, NOT GATED ON postpartumActive, and that is a deliberate departure from
  // how the audit first scoped this. Postpartum is the highest-prior cohort, but it is nowhere near
  // the only one: perimenopause and later life, chronic cough, high-impact exercise and simple age
  // all produce the same symptoms in women who were never pregnant. Gating would have hidden them
  // from most of the people who have them — the same mistake the dyspareunia gate would have made,
  // and what §9's own "demote, don't hide" rule exists to prevent. Postpartum users should be
  // reached by PROMOTING these (rankLogControls/orderDayTabs already read postpartum state), which
  // is a ranking change, not a visibility one.
  //
  // These are three separate ids rather than one "leakage" chip because the pelvic-floor network's
  // whole discrimination is between them: leaking ON EXERTION points at stress incontinence,
  // leaking after a sudden URGE at urgency incontinence, and the two together at mixed. Collapsing
  // them into one chip would collect a variable that answers none of those questions.
  {id:'exertion_leakage',labelKey:'symptom.label.exertion_leakage',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-292.75 -544.25)"><path d="M289.01 546.747C287.21 546.747 285.75 545.358 285.75 543.645C285.75 541.932 287.21 540.543 289.01 540.543C289.285 539.323 290.266 538.328 291.582 537.931C292.898 537.535 294.352 537.798 295.393 538.623C296.435 539.447 296.907 540.704 296.632 541.924H297.325C298.664 541.924 299.75 543.004 299.75 544.337C299.75 545.67 298.664 546.75 297.324 546.75H289.01" stroke="currentColor"/><path d="M290.25 548.75C290.25 549.026 290.474 549.25 290.75 549.25C291.026 549.25 291.25 549.026 291.25 548.75H290.75H290.25ZM290.75 546.75H290.25V548.75H290.75H291.25V546.75H290.75Z" fill="currentColor"/><path d="M292.75 548.75V550.75" stroke="currentColor"/><path d="M295.75 548.75V549.75" stroke="currentColor"/></g></>},
  {id:'urge_leakage',labelKey:'symptom.label.urge_leakage',icon:<g strokeWidth="1"><><path d="M12 4c3 3.6 4.5 6.2 4.5 8.4a4.5 4.5 0 0 1-9 0C7.5 10.2 9 7.6 12 4z"/><path d="M3.5 6.5l2 1.5M20.5 6.5l-2 1.5"/></></g>},
  {id:'pelvic_bulge',labelKey:'symptom.label.pelvic_bulge',icon:<g strokeWidth="1"><><path d="M5 8h14"/><path d="M7 8c0 5 2.2 8.5 5 8.5S17 13 17 8"/><line x1="12" y1="16.5" x2="12" y2="20"/></></g>},
];

// Derives the chip selection + severity levels for a day entry.
// DRSP sync (§7.3): a chip is also selected (derived, not written) when its mapped DRSP item
// is rated ≥2. This is render-time only — nothing is written to symptoms[]/sympLevels.
// The threshold ≥2 is correct: DRSP 1 means "not at all", so ≥2 is the present/absent boundary.
//
// IMPORTANT: this function must NEVER write to e.symptoms or e.sympLevels. The derived nature
// of the DRSP→chip sync is a hard invariant:
//   1. It lets decoy mode hide drsp by stripping one field (not two).
//   2. It keeps symptomPatterns running on tap-log data only (preventing contamination).
//   3. It avoids silent scale corruption (sympLevels accepts 1–3 only; drsp is 1–6).
// Any PR touching this function must re-check those three properties. See spec §7.3.
function poolSymptoms(e){
  if(!e) return {selected:[], levels:{}, fromDrsp:[], tapped:[]};
  const sel=new Set();
  [...(e.symptoms||[]),...(e.pmsSymptoms||[]),...(e.postSymptoms||[])].forEach(id=>sel.add(canonSym(id)));
  const tapped=[...sel]; // what she logged from the chips herself, before any DRSP derivation
  const levels={}; const src=e.sympLevels||{};
  for(const k in src){ const c=canonSym(k); if(levels[c]==null) levels[c]=src[k]; }

  // Derived DRSP→chip highlight. Only adds to `sel`; never writes to the entry.
  // `fromDrsp` names every chip the DRSP rating lights, whether or not it is ALSO tap-logged. The
  // grid needs it because the chip's «حذف این علامت» only edits `symptoms[]`: on a chip lit by the
  // rating that button did nothing visible, and a user reported anxiety she "could not turn off" on
  // six straight days (2026-12-16). The sheet now says where the chip comes from and links to the
  // rating instead — §7.3's one-way rule (a chip tap never edits `drsp`) still holds.
  const fromDrsp=[];
  const drsp=e.drsp;
  if(drsp){
    for(const [sid, n] of Object.entries(DRSP_ID_TO_N)){
      const rating=drsp[String(n)];
      if(typeof rating==='number' && rating>=2){ sel.add(sid); fromDrsp.push(sid); }
    }
  }

  return {selected:[...sel], levels, fromDrsp, tapped};
}

// Minimal default chip set — high-prevalence, clinically meaningful, low-noise.
// Shown to users who haven't customized their symptom list. All 22 symptoms are always
// available via Settings; this is just the out-of-box selection.
const DEFAULT_ENABLED_SYMPTOMS=[
  'cramps','bloating','fatigue','headache','backache',
  'mood_swings','irritability','anxiety','breast_tender','ovulation_pain',
];

// How many logged days carry each symptom id. Drives the user's-own-order chip grid.
function countSymptomUsage(days){
  const counts={};
  for(const e of Object.values(days||{})){
    if(!e||typeof e!=='object') continue;
    for(const id of poolSymptoms(e).selected) counts[id]=(counts[id]||0)+1;
  }
  return counts;
}

// Most-used first; Array.prototype.sort is stable, so ties keep the catalogue order.
function sortByUsage(items, counts){
  return [...items].sort((x,y)=>(counts[y.id]||0)-(counts[x.id]||0));
}

// The Symptoms panel's three blocks, in the order the design 2026-10-16 frame lays them out (read right
// to left, row by row): mind and mood; the body; the pelvic floor and vulva. `cramps`, `urge_leakage`
// and `pelvic_bulge` are not in the frame and were not dropped: cramps takes the body block's one
// empty slot, the other two close the pelvic block. GranularSymptomGrid appends any id missing here
// as a last block, so a symptom added to the catalog later still shows.
// `digestive` moved from the pelvic-floor block to the body block, beside `bloating` (2026-11-18): a
// user asked whether diarrhoea and constipation could be logged at all — the chip existed, but nobody
// looks for a bowel symptom among the pelvic-floor and vulval ones.
const SYMPTOM_SHEET_GROUPS = [
  ['fatigue','mood_swings','depression','irritability','food_craving','insomnia','anxiety','brainfog','hot_flash'],
  ['acne','breast_tender','nausea','headache','pelvic_heavy','stomach','dizziness','leg_weakness','backache','bloating','digestive','ovulation_pain','cramps'],
  ['exertion_leakage','dyspareunia','vaginal_burning','vaginal_itching','vaginal_dryness','urge_leakage','pelvic_bulge'],
];

// A symptom id's display label, from whichever catalog carries it; an unknown id renders as
// itself rather than as nothing.
const ALL_SYMPTOM_ENTRIES = [...SYMPTOMS, ...SYMPTOMS_PERIOD, ...SYMPTOMS_PMS, ...SYMPTOMS_POSTPERIOD];
function symptomLabel(id) {
  const key = ALL_SYMPTOM_ENTRIES.find(s => s.id === id)?.labelKey;
  return key ? t(key) : id;
}

export { symptomLabel, SYMPTOM_SHEET_GROUPS, countSymptomUsage, sortByUsage, ENERGY_LEVELS, SYMPTOMS_PERIOD, MUCUS_TYPES, SYMPTOMS_PMS, SYMPTOMS_POSTPERIOD, SYMPTOMS, poolSymptoms, DEFAULT_ENABLED_SYMPTOMS };
