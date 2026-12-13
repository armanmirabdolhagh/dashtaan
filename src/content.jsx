// DISTURBANCES — the one JSX-bearing export of what used to be this whole module. Everything
// else moved to content-core.js on 2026-09-21 so that node can load it directly; see that file's
// header for why. This module re-exports all of it, so importing from content.jsx keeps working
// exactly as before.
//
// Add a JSX-bearing export here. Add anything else to content-core.js — putting plain data back
// in this file re-breaks every pure-node test that reaches it through notifications.js.

// Order and icons from the design 2026-10-14 day-sheet frame (read right to left, row by row). Each
// icon keeps the frame's own coordinates; the <g> maps its ~14px box onto the 24-unit grid <I>
// draws in, at the frame's 1px line weight.
const DISTURBANCES=[
  {id:'illness',labelKey:'disturbance.label.illness',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-269.75 -156.6)"><circle cx="269.75" cy="156.6" r="6"/><circle cx="267.583" cy="155.052" r=".62" fill="currentColor" stroke="none"/><circle cx="271.917" cy="155.052" r=".62" fill="currentColor" stroke="none"/><path strokeWidth=".6" d="M268.202 158.767C268.632 158.299 270.059 157.838 270.988 158.767M267.292 153.545C267.176 153.745 266.758 154.131 266.017 154.083M273.19 154.139C272.966 154.194 272.398 154.162 271.916 153.596"/></g></>},
  {id:'poor_sleep',labelKey:'disturbance.label.poor_sleep',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-168.5 -156.6)"><path d="M164 150.1H168L164 155.1H168M168 158.1H173L168 163.1H173"/></g></>},
  {id:'stress',labelKey:'disturbance.label.stress',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-69.5 -155.6)"><path d="M72.5 155.1L69.5 160.1"/><path d="M75.5 160.1C75.9116 159.112 76.0729 158.038 75.9697 156.973C75.8665 155.908 75.5019 154.885 74.9083 153.994C74.3148 153.104 73.5105 152.374 72.5671 151.869C71.6236 151.364 70.5701 151.1 69.5 151.1C68.4299 151.1 67.3764 151.364 66.4329 151.869C65.4895 152.374 64.6852 153.104 64.0917 153.994C63.4981 154.885 63.1335 155.908 63.0303 156.973C62.9271 158.038 63.0884 159.112 63.5 160.1H75.5Z"/></g></>},
  {id:'late_wake',labelKey:'disturbance.label.late_wake',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-269 -202.1)"><circle cx="269" cy="202.1" r="5.833"/><path d="M271.164 203.955L269.356 202.876C269.041 202.689 268.784 202.24 268.784 201.873V199.481"/></g></>},
  {id:'travel',labelKey:'disturbance.label.travel',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-167 -201.1)"><path d="M165.02 207.56L166.573 206.253C166.806 206.053 167.193 206.053 167.426 206.253L168.98 207.56C169.34 207.74 169.78 207.56 169.913 207.173L170.206 206.287C170.28 206.073 170.206 205.76 170.046 205.6L168.533 204.08C168.42 203.973 168.333 203.76 168.333 203.607V201.707C168.333 201.427 168.54 201.293 168.8 201.4L172.073 202.813C172.586 203.033 173.006 202.76 173.006 202.2V201.34C173.006 200.893 172.673 200.38 172.26 200.207L168.533 198.6C168.426 198.553 168.333 198.413 168.333 198.293V196.293C168.333 195.667 167.873 194.927 167.313 194.64C167.113 194.54 166.88 194.54 166.68 194.64C166.12 194.927 165.66 195.673 165.66 196.3V198.3C165.66 198.42 165.566 198.56 165.46 198.607L161.74 200.213C161.326 200.38 160.993 200.893 160.993 201.34V202.2C160.993 202.76 161.413 203.033 161.926 202.813L165.2 201.4C165.453 201.287 165.666 201.427 165.666 201.707V203.607C165.666 203.76 165.58 203.973 165.473 204.08L163.96 205.6C163.8 205.76 163.726 206.067 163.8 206.287L164.093 207.173C164.213 207.56 164.653 207.747 165.02 207.56Z"/></g></>},
  {id:'alcohol',labelKey:'disturbance.label.alcohol',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-69.5 -201.6)"><path d="M66.17 195.1C65.9228 195.099 65.6838 195.189 65.4991 195.353C65.3144 195.517 65.1972 195.744 65.17 195.99C65.06 197.05 65 198.65 65 199.1C65 201.72 67 203.1 69.5 203.1C72 203.1 74 201.72 74 199.1C74 198.65 73.94 197.1 73.83 195.99C73.8028 195.744 73.6856 195.517 73.5009 195.353C73.3162 195.189 73.0772 195.099 72.83 195.1H66.17Z"/><path d="M69.5 203.1V208.1M67.5 208.1H71.5"/></g></>},
  {id:'fasting',labelKey:'disturbance.label.fasting',icon:<><g strokeWidth="1" transform="translate(12 12) scale(1.7) translate(-267.5 -248.6)"><path d="M264.75 243.493V251.35"/><path d="M266.715 243.493V245.457C266.715 245.715 266.664 245.971 266.565 246.209C266.466 246.447 266.322 246.664 266.139 246.846C265.957 247.029 265.74 247.173 265.502 247.272C265.264 247.371 265.008 247.421 264.75 247.421C264.229 247.421 263.73 247.214 263.361 246.846C262.993 246.478 262.786 245.978 262.786 245.457V243.493"/><path d="M262.393 253.707L272.607 243.493"/><path d="M271.822 247.421C272.135 248.572 272.268 249.765 272.214 250.957H268.679M268.679 247.421V243.493C269.514 243.928 270.231 244.559 270.769 245.331M268.679 253.707V250.171"/></g></>},
];

// Re-exported by NAME, not `export * from './content-core.js'`. oxlint's import/named rule does
// not follow a star re-export, so the star form left every named import from this module — five of
// them in components.jsx alone — reported as "named import not found": 5 lint errors against code
// that built and tested clean. Keep this list explicit, and add to it when content-core.js gains an
// export.
export { PHASE_LABELS, REGULARITY_LABELS, regularityLabel, PHASE_EXPLANATIONS, MICRO_INSIGHTS,
  microInsight, SYMPTOM_CONTEXT, SYMPTOM_METABOLIC_NOTE, dailyQuotes, registerContent,
  registerContentLoader, ensureContent, dischargeSelfCheck, painSelfCheck, bleedSelfCheck,
  bbtGuide, irregularCycleGuide, feverTssGuide, painReliefGuide, emergencyContraceptionGuide,
  birthControlComparisonGuide, SYMPTOM_CLUSTER_NOTES, safetyNote, SHARE_MESSAGES } from './content-core.js';
export { DISTURBANCES };
