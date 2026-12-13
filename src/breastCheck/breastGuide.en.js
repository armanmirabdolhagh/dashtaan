// Breast self-check guide — English (added 2026-09-26). Rendered by tabs/BreastCheckPage.jsx.
//
// A DOCUMENT, not UI labels: it lives in its own per-locale module (the Wiki's pattern) rather than
// in t() keys, and rather than in content.<locale>.js, because sw.js imports every content module
// statically and a guide the service worker never renders has no business in it. The page imports
// only the locale she reads, when she opens it.
//
// Self-reviewed 2026-09-26 against NHS, Memorial Sloan Kettering and Iran's national early-detection
// programme (see the clinical-copy review list). NOT YET REVIEWED by a clinician or a native speaker.
// the clinical-copy review list lists it with the constraints a reviewer must keep. Every locale must keep the same shape as breastGuide.fa.js
// (test/breast-check.test.js).
export const BREAST_GUIDE = {
  "title": "Breast self-check",
  "intro": "The point isn't to find cancer yourself. It's to know your breasts — how they usually look and feel under your hand — so that if something changes, you notice early and get it seen early. Once a month and about five minutes is enough.",
  "when": {
    "title": "When?",
    "cycle": "The best time is 3 to 5 days after your period ends. Your breasts are less swollen and less tender then, so changes are easier to feel.",
    "noCycle": "If you don't have periods — because of pregnancy, breastfeeding, menopause or a contraceptive that stops them — pick a fixed day each month, such as the 1st."
  },
  "steps": [
    {
      "title": "Look",
      "text": "In front of a mirror, look at your upper body three ways: arms by your sides, hands on your hips (press a little to tighten your chest muscles), and arms raised above your head. Look for a change in shape or size, dimpled or puckered skin, redness or darkening of the skin, a scaly or crusted nipple, or a nipple that has recently turned inward. It's normal for the two breasts not to be exactly the same size."
    },
    {
      "title": "Feel",
      "text": "Lie down with a small pillow under the shoulder on that side and put that arm behind your head. With the flat pads of the middle three fingers of your other hand — not the fingertips — make small, coin-sized circles. Feel each spot at three pressures: light for just under the skin, medium, and firm for the deep tissue near the ribs. Cover the whole area: from your collarbone down to your bra line, and from your armpit to the middle of your chest. Start at the armpit and work across in up-and-down strips so no spot is missed."
    },
    {
      "title": "Armpit and nipple",
      "text": "Feel your armpit with the same circles while your arm is only slightly raised — raising it all the way tightens the tissue there and makes it harder to feel. Don't forget above your collarbone; breast tissue reaches into the armpit. Just look at the nipple and feel around it; there's no need to squeeze. Discharge that only appears when you squeeze usually isn't a concern; discharge that comes out on its own (when you're not pregnant or breastfeeding) is. Then repeat everything on the other side."
    }
  ],
  "shower": "If it's easier, you can also feel in the shower with a soapy hand — fingers glide more easily over wet skin. Lying down still works best, because the tissue spreads out more evenly.",
  "figures": {
    "poses": "Three positions in front of the mirror",
    "coverage": "The whole area, strip by strip: collarbone to below the bra line, armpit to the middle of the chest",
    "pressure": "Three pressures at each spot: light, medium, firm"
  },
  "labels": {
    "armsDown": "Arms down",
    "handsOnHips": "Hands on hips",
    "armsUp": "Arms up",
    "light": "Light",
    "medium": "Medium",
    "firm": "Firm",
    "collarbone": "Collarbone",
    "armpit": "Armpit",
    "sternum": "Mid-chest",
    "braLine": "Bra line"
  },
  "normal": {
    "title": "What's normal?",
    "points": [
      "Breast tissue is naturally a little uneven and grainy, especially toward the armpit.",
      "A firm ridge along the lower edge of each breast, felt on both sides.",
      "Heaviness, tenderness or lumpiness in the days before a period that goes away afterwards.",
      "One breast slightly larger or lower than the other — if it has always been that way.",
      "Breast pain or tenderness on its own, especially before a period, is usually not a sign of cancer; and milky discharge during pregnancy and breastfeeding is normal."
    ],
    "rule": "A simple rule: what feels the same in both breasts, or comes and goes with your cycle, is usually normal. What is new and on one side only is worth having checked."
  },
  "doctor": {
    "title": "When to see a doctor",
    "points": [
      "A new lump or thickening in the breast or armpit",
      "A new change in the shape or size of one breast",
      "Dimpling, puckering, or skin that looks like orange peel",
      "Redness or darkening of the skin, a rash, or scaling on the skin or nipple that doesn't heal",
      "A nipple that has recently turned inward or changed direction",
      "Discharge from the nipple on its own (when you're not pregnant or breastfeeding), especially bloody or from one side only",
      "Swelling or a lump in the armpit or around the collarbone",
      "Pain in one spot that doesn't go away as your cycle moves on"
    ],
    "note": "Most of these changes are not cancer, and many are benign — but only an examination can say so for sure. Don't wait for it to go away; book an appointment within the next few days. A GP, a gynaecologist, a breast clinic or your local health centre can examine you — health centres often have a female midwife or nurse who does breast exams and can refer you if needed.",
    "wait": "If it's only lumpiness in the days before your period and you're not sure, check again 3 to 5 days after your period ends; if it's still there, book the appointment. A distinct new lump, or any change in the skin or nipple, doesn't need to wait."
  },
  "screening": {
    "title": "This doesn't replace a clinical exam or a mammogram",
    "text": "Self-checks help you notice changes sooner, but they can't find very small lumps, and on their own they haven't been shown to prevent deaths from breast cancer. So also have regular breast exams by a doctor or midwife from around age 30, as your local health service recommends, and mammograms usually from around 40, as your doctor advises. If your mother, sister or daughter has had breast or ovarian cancer, talk to your doctor about a screening plan sooner."
  },
  "pregnancy": {
    "title": "Pregnancy and breastfeeding",
    "text": "During pregnancy and breastfeeding, breasts get bigger, firmer and lumpier — that's normal. Keep looking and feeling once a month; if you're breastfeeding, do it after a feed, when the breast is emptier. Tell your doctor or midwife about any lump that's still there after a week. A red, hot, painful area, especially with a fever, needs to be seen the same day or the next."
  },
  "adolescent": {
    "title": "If your periods started recently",
    "text": "Breasts keep developing for several years after your first period. A firm bump under the nipple, tenderness, or one breast being bigger than the other is very common during these years. You don't need to search for lumps every month — just get to know your body, and if something worries you, talk to an adult you trust or a doctor."
  }
};
