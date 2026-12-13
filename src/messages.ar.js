// Arabic message bundle. REGISTERED (i18n.js's ENABLE_DRAFT_AR) since 2026-08-24.
//
// ⚠️ THIS HEADER DID NOT EXIST UNTIL 2026-09-05, and i18n.js has pointed at it ("see
// messages.ar.js's header") the whole time. A cross-reference to a comment nobody wrote reads, to
// anyone following it, as a review record that must be somewhere else — so the absence propagated
// exactly the uncertainty D3 was opened to resolve.
//
// REVIEW STATUS — **REVIEWED on BOTH axes, 2026-09-05, a deliberate product decision.** Native-speaker AND
// clinician. This supersedes every earlier statement in this repo, which variously described the
// bundle as a 16-key demo, as unregistered, and as unreviewed; all three were stale (corrected 2026-09-05,
// decision D3).
//
// What that clears, specifically, because this is the half that mattered: the CLINICAL Arabic —
// emergency-contraception dosing, every «when to see a doctor» string, the vulvovaginal and
// ovulation-pattern cards, the DRSP item copy. Those were the strings the old "unreviewed" status
// existed to hold back, on the stated ground that a plausible-looking mistranslation of when to
// seek care is a safety problem rather than a cosmetic one.
//
// ✅ **THE 79-KEY GAP IS CLOSED — 2026-09-07, the maintainers' explicit ask.** This header said, until that
// date, that 79 of fa's keys had no ar value at all (screening 24, symptom 14, discharge 14, wiki
// 13, settings 7, 7 elsewhere), rendering in Persian to an Arabic user through t()'s fallback.
// Every one of them is now written; `ar ⊆ fa` is complete and placeholder sets match per key.
//
// 🔴 **AND THAT MAKES THIS FILE'S REVIEW STATUS MIXED, NOT REVIEWED — read this before quoting the
// clearance above.** D3 cleared the strings that EXISTED on 2026-09-05. The 79 written on
// 2026-09-07 did not exist then, are authored rather than reviewed, and about a third of them are
// clinical: the five symptom.context.* pairs (pelvic-floor leakage, prolapse sensation, dyschezia,
// dyspareunia), feed.alert.iudPregnancy.suffix, and the whole discharge.* vocabulary. They carry
// the same constraints as their Persian sources — no condition named that fa does not name, the
// IUD/ectopic negation kept explicit — but constraints observed by the author are not a
// native-speaker or clinician pass. Treat the 2026-09-07 block at the END of this file as
// UNREVIEWED until someone reviews it; the rest of the bundle keeps its 2026-09-05 clearance.
// Index task 47's Persian list has an Arabic sibling again, and this is it.
//
// 🔴 **A SECOND UNREVIEWED BLOCK, 2026-09-21 — Digital Twin.** Seventeen more keys were written
// into this bundle the day the Digital Twin feature was transferred from the second clone:
// notifSettings.toggles.habitNudge.{label,desc}, notif.habitNudge.{title,body},
// twin.action.openInRest (key removed 2026-09-27), and the {title,desc,why} triples of the four micro-habits
// (crampHeatBreath, shoulderRoll, bedtimeShift, pelvicQuickTap). Their Persian sources are
// themselves marked Unreviewed in the clinical-copy review list, so the Arabic cannot be better
// reviewed than they are. Two of them state a MECHANISM — heat increasing uterine blood flow,
// the luteal phase unsettling sleep — and those are the ones a clinician has to see.
// The same applies to en/es/fr/ps/ur, written in the same pass. Treat all seventeen as
// UNREVIEWED in every locale including fa; the rest of this bundle keeps its stated status.
//
// Three keys are now PLURALIZED for real (wiki.search.resultCount, wiki.article.itemCount,
// notif.coOccurrence.body) — the machinery has existed since 2026-08-24 and had no production user
// outside the two calendar countdowns until now. «٣ مقالات» and «١١ مقالةً» are different words.
//
// A future EDIT to any string here re-opens review for that string, exactly as it does for fa —
// same standing rule, and it applies to reviewed copy specifically because it is reviewed.

// ⚠️ THE DATA MOVED TO `./messages/ar.json` ON 2026-09-12. The header above is the review record
// and is the reason this wrapper exists at all: JSON cannot carry a comment, and losing the clinical
// review status of a message bundle to a refactor would be a worse trade than any byte count.
//
// WHY THE SPLIT. `sw.js` reaches this file through `notifications.js`, and vite-plugin-pwa's
// injectManifest build hardcodes `output.inlineDynamicImports: true` — so every `import()` in the
// service worker's graph is inlined and all seven bundles ended up inside sw.js: 1.7 MB, ~9,000
// message keys, parsed on EVERY service-worker startup (every push, every periodic sync) on the
// low-end Android phones this app targets. A `?url` import of a JSON asset is the one thing that
// does not inline, which is why the data is JSON now.
//
// WHO READS WHICH. The app imports THIS module (`main.jsx`'s loaders, via `import()`), so the JSON
// is bundled into a per-locale chunk exactly as before and nothing about the app path changed.
// `sw.js` imports `./messages/ar.json?url` and fetches it, so the service worker carries no
// message data of its own beyond the Persian fallback. Each context downloads one copy; the two
// build outputs are not both shipped to the same client.
//
// Persian is deliberately NOT split: `messages.fa.js` is a static import because it is the
// synchronous `t()` fallback and has to be in memory before the first render.
// `with { type: 'json' }` is REQUIRED, not decorative: node's ESM loader refuses a JSON import
// without the attribute, so omitting it makes this module throw in the test environment while
// working perfectly under Vite — ensureBundle then resolves false and every assertion about a
// non-Persian string silently reads the Persian fallback. Caught exactly that way on 2026-09-12.
import MESSAGES from './messages/ar.json' with { type: 'json' };


export const MESSAGES_AR = MESSAGES;
