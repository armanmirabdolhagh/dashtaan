// Armenian (hy) locale messages bundle: EASTERN Armenian in the REFORMED spelling used in Armenia
// (a deliberate product decision, 2026-12-23; Iran's Armenians write the classical spelling, so it reads as
// "from Armenia" to them). Added 2026-12-23.
//
// ⚠️ NOT REVIEWED by a native speaker or a clinician. Translated by Claude from messages/en.json;
// clinical words follow Armenian Ministry of Health / UNFPA Armenia publications (դաշտան,
// ձվազատում, ներարգանդային պարույր). See the clinical-copy review list, 2026-12-24.
//
// Two things a reviewer must keep:
//   - The app's name stays «Dashtaan» in Latin letters. «Դաշտան» is the Armenian word for
//     menstruation itself, so spelling the name in Armenian would announce what the app is.
//   - No plural category keys on purpose: an Armenian noun stays singular after a number («3 օր»),
//     so the base key is right at every count.
//
// The data is JSON for the reason messages.fr.js explains: sw.js fetches it instead of inlining it.
import MESSAGES from './messages/hy.json' with { type: 'json' };

export const MESSAGES_HY = MESSAGES;
