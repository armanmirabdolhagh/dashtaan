import { baseLanguage } from './locale-core.js';

// SUGGESTED practitioners, pre-seeded once when the interface language is Persian ('fa').
//
// THE PUBLISHED SOURCE SHIPS NO LIST. `DEFAULT_FA_DOCTORS` is empty here; the mechanism around it —
// seeding once, the «پیشنهادی» badge, the Persian-only gate — is kept, so a build can supply its
// own list. The tests exercise that mechanism against a fictional fixture
// (test/fixtures/suggested-doctors.fixture.cjs), never against real people.
// `test/default-doctors.test.js` fails if a list is committed here.
//
// If a build does supply entries: the word is «پیشنهادی» / "suggested", never «امن» / "safe". A
// suggestion passes on someone else's recommendation; it is not a vetting by anyone, and the badge
// must keep saying so. Only list practitioners who have agreed to be listed.
//
// Entries are structured like user-added doctors: she can search, edit and delete them, and a
// deletion sticks (`defaultDoctorsSeeded` in App.jsx stops the list re-seeding over her choices).
// Phone numbers render as tel: links; DoctorPage.jsx splits on ' / ' for entries with two numbers.

// The `safe-doc-NN` id prefix is FROZEN, despite naming the word this file avoids. These ids are
// persisted in users' storage and are the only thing distinguishing a suggested entry from one she
// typed herself; renaming them would drop the badge from every seeded entry on every device. The
// prefix is an internal key, not copy — nothing renders it.
const SUGGESTED_ID_PREFIX = 'safe-doc-';

/**
 * Whether a doctor record came from the pre-seeded suggestion list rather than from the user.
 * Derived from the id rather than stored as a field ON PURPOSE: `sanitizeDoctors` (engine.js)
 * keeps exactly id/name/phone/address/createdAt and drops everything else, so a `suggested: true`
 * flag would survive in memory, vanish on the next load, and take the badge with it.
 */
export function isSuggestedDoctor(doctor) {
  return typeof doctor?.id === 'string' && doctor.id.startsWith(SUGGESTED_ID_PREFIX);
}

export const DEFAULT_FA_DOCTORS = Object.freeze([]);

/**
 * Whether the suggested list belongs in front of a user reading THIS locale.
 *
 * The entries are Iran-specific and written entirely in Persian — names, specialties and street
 * addresses — so this is the one rule behind both halves of their lifecycle: whether to seed them
 * (below) and whether to RENDER them (tabs/DoctorPage.jsx). The list is for Persian readers: an
 * Arabic interface showing a Persian name over a Tehran address is not a translation gap to be
 * closed later — names are not translatable, they are who the practitioners are.
 *
 * baseLanguage, not `locale === 'fa'`. Locales may carry a region subtag (AGENTS.md: `fa-IR`,
 * `ar-SY`) — digit tables and message bundles have keyed on the base since the subtag support
 * landed, and a strict equality check here would hand a `fa-IR` user an empty list while her
 * interface was in Persian. Latent rather than live today, because the language picker writes
 * base codes; latent is how it stays until something writes a subtag, and then it is silent.
 */
export function shouldShowSuggestedDoctors(locale) {
  return baseLanguage(locale) === 'fa';
}

/**
 * Returns the pre-seeded suggestion list for a given locale.
 * Only Persian ('fa') has one — the entries are Iran-specific, so seeding them for any other
 * locale would hand a woman in Madrid a Tehran phone number.
 */
export function getDefaultDoctors(locale) {
  return shouldShowSuggestedDoctors(locale) ? [...DEFAULT_FA_DOCTORS] : [];
}
