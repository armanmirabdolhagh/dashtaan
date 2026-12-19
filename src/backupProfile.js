// Backup-profile extraction — the "which fields does a restore apply, and how are they
// sanitized" logic shared by every import path in tabs/DataTab.jsx (plaintext replace, encrypted
// restore). Pulled out of DataTab.jsx on 2026-08-08 into its own dependency-light module, same
// "pure, no React" posture engine.js already holds for the same reason: DataTab.jsx is a React/JSX
// file (imports React, icons.jsx, components.jsx, ~36k-token component tree) that node:test can't
// require() directly, so this logic had no way to get a real regression test against the actual
// code path rather than a copy of it (see App.jsx's own line-24 comment on why that distinction
// matters here). No behavior changed in the move — same functions, same call sites in DataTab.jsx,
// just relocated.
import {
  sanitizeContraceptionHistory, sanitizeContraceptionState, sanitizeDoctors,
  sanitizeEmergencyContraception, sanitizeMissedContraceptionDose, sanitizeMrsAssessments,
  sanitizePostpartum,
  sanitizePostpartumHistory, sanitizePregnancyHistory, sanitizePregnantSince, sanitizeProfile, sanitizeProfileName, sanitizeTests, sanitizeVisitRecords, sanitizeEnabledTabs } from './engine.js';
import { sanitizeBreastChecks, sanitizeBreastCheckReminder } from './breastCheck/breastCheck.js';
import { sanitizeScreeningResults } from './screening/screeningResults.js';
import { loadAttachments, saveAttachmentsMap, materializeImportedAttachments, deleteAttachmentFile } from './attachments.js';

// Added 2026-08-06, closing EXPORT_SCHEMA.md's disclosed gap: contraception/postpartum/pregnancy
// state was never in the backup file at all (only days/deleted/doctorVisits were), even though it
// gates real suppression/confidence logic and isn't "cheap to redo" the way the still-excluded
// settings fields are. Shared by both import paths
// (plaintext applyImport and the encrypted restore button in DataTab.jsx) so they can't drift apart
// on which fields get pulled or how each gets sanitized. Every field is `'key' in src ?
// sanitize(...) : undefined` rather than a bare `src.key ?? default` — an OLDER backup file that
// predates this export addition genuinely lacks the key, and `undefined` is what tells saveAll
// (App.jsx) to leave the device's current live value untouched rather than overwriting it with an
// absence.
//
// Extended 2026-08-07 (Data-tab redesign) with profileName/tests/doctors/visitRecords — the three
// new archive arrays plus the editable display name. Same "replace only, never merge" reasoning as
// the fields above: silently overwriting a live archive of test results / doctor notes on a casual
// merge import would be surprising, so these only ever apply on a genuine replace.
//
// Extended 2026-08-09 with mrsAssessments — the MRS (Menopause Rating Scale) periodic-assessment
// archive (see engine.js's sanitizeMrsAssessments comment). Same replace-only reasoning: a casual
// merge import silently overwriting her live MRS history with an older device's would be surprising
// in exactly the way the fields above already avoid.
//
// Extended 2026-08-09 (same day, second change) with postpartumHistory — array of PAST,
// already-superseded {since} episodes (see engine.js's `postpartum.history` param comment on
// analyze()). A sibling top-level key to `postpartum`, not nested inside it, same shape as
// contraceptionHistory sitting alongside `contraception` above.
//
// Extended 2026-08-16 with `profile` — the profile-driven-onboarding object (see engine.js's
// sanitizeProfile comment). Same replace-only reasoning as everything above: silently overwriting
// her live life-stage/intent answers from a casual merge import would be surprising. It also
// carries a version field precisely so a v1 profile restored into a later build migrates through
// sanitizeProfile rather than being dropped — which is why it goes through the sanitizer here and
// not through a bare passthrough.
function extractProfileFields(src){
  const pp = 'postpartum' in src ? sanitizePostpartum(src.postpartum) : undefined;
  return {
    contraception: 'contraception' in src ? sanitizeContraceptionState(src.contraception) : undefined,
    contraceptionHistory: 'contraceptionHistory' in src ? sanitizeContraceptionHistory(src.contraceptionHistory) : undefined,
    emergencyContraception: 'emergencyContraception' in src ? sanitizeEmergencyContraception(src.emergencyContraception) : undefined,
    missedContraceptionDose: 'missedContraceptionDose' in src ? sanitizeMissedContraceptionDose(src.missedContraceptionDose) : undefined,
    postpartumSince: pp!==undefined ? (pp?.since ?? null) : undefined,
    postpartumBreastfeeding: pp!==undefined ? (pp?.breastfeeding ?? false) : undefined,
    postpartumHistory: 'postpartumHistory' in src ? sanitizePostpartumHistory(src.postpartumHistory) : undefined,
    pregnantSince: 'pregnantSince' in src ? sanitizePregnantSince(src.pregnantSince) : undefined,
    // pregnancyHistory (added 2026-09-24): dates-only past pregnancies — see engine.js's
    // sanitizePregnancyHistory. Replace-only like every field here.
    pregnancyHistory: 'pregnancyHistory' in src ? sanitizePregnancyHistory(src.pregnancyHistory) : undefined,
    profileName: 'profileName' in src ? sanitizeProfileName(src.profileName) : undefined,
    tests: 'tests' in src ? sanitizeTests(src.tests) : undefined,
    doctors: 'doctors' in src ? sanitizeDoctors(src.doctors) : undefined,
    visitRecords: 'visitRecords' in src ? sanitizeVisitRecords(src.visitRecords) : undefined,
    mrsAssessments: 'mrsAssessments' in src ? sanitizeMrsAssessments(src.mrsAssessments) : undefined,
    // breastChecks (added 2026-09-26): the breast self-check archive. Replace-only like every archive
    // here; the sanitizer drops an unknown record rather than the whole list.
    breastChecks: 'breastChecks' in src ? sanitizeBreastChecks(src.breastChecks) : undefined,
    // screeningResults (added 2026-12-16): results she chose to save, {id, toolId, date, totalScore,
    // band}. This function only runs on REPLACE; merge UNIONS them instead (DataTab hands the file's
    // list to App.jsx's mergeScreeningResults, local wins). A file without the key (any older backup)
    // leaves them untouched; the sanitizer is total.
    screeningResults: 'screeningResults' in src ? sanitizeScreeningResults(src.screeningResults) : undefined,
    // Its reminder switch too — see sanitizeBreastCheckReminder for why this one setting travels.
    // NOT a saveAll field: App.jsx's onImport folds it into notifSettings.
    breastCheckReminder: 'breastCheckReminder' in src ? sanitizeBreastCheckReminder(src.breastCheckReminder) : undefined,
    // expertAssessments was restored here until 2026-08-30. Deliberately NOT read any more:
    // an older backup may still carry the array, and silently ignoring it is what stops a
    // removed feature's data resurrecting on a build that has nothing to display it.
    profile: 'profile' in src ? sanitizeProfile(src.profile) : undefined,
    // Extended 2026-09-12 with `enabledTabs` — the two-slot optional-tab pool (games/wiki/
    // screening). Same replace-only reasoning as everything above, and it closes a claim that had
    // no implementation: engine.js's sanitizeEnabledTabs comment says "a backup written by a build
    // that had `screening` cannot enable a tab this build does not have", which described a guard
    // on a path that did not exist — no backup carried the field at all. It does now, so the
    // sanitizer's totality is load-bearing rather than decorative.
    enabledTabs: 'enabledTabs' in src ? sanitizeEnabledTabs(src.enabledTabs) : undefined,
  };
}

// Attachment blobs (added 2026-08-07) live outside the main profile object (see attachments.js's
// header comment), so a backup file needs its own explicit merge/replace step for them, same shape
// as extractProfileFields above but async (IndexedDB) rather than a plain object transform. Merge
// favors the on-device copy on an id collision — practically impossible (ids are random) but keeps
// the same "existing wins" posture as the days merge above. Replace drops attachments the file
// doesn't reference, matching how tests/doctors/visitRecords themselves are fully replaced too.
//
// 2026-11-14, two changes:
//  - MERGE no longer imports attachments. The records that point at them (tests, visitRecords) are
//    replace-only, so a merge stored files nothing on the device referenced: invisible to her, not
//    deletable except by a wipe, and carried into every later backup.
//  - REPLACE now deletes the OPFS files of the attachments it replaces. Swapping the metadata map
//    alone left the old files' bytes in OPFS, unreachable, until a wipe.
async function mergeAttachmentsFromImport(fileAttachments, mode){
  if(mode!=='replace') return;
  if(!fileAttachments || typeof fileAttachments!=='object') return;
  const existing = await loadAttachments();
  // materializeImportedAttachments writes each entry's binary into OPFS when available (2026-09-06)
  // and returns the metadata-only map storage.js's 'attachments' key now expects — see
  // attachments.js's own header comment for the feature-detected OPFS/base64 choice this makes.
  const incoming = await materializeImportedAttachments(fileAttachments);
  await saveAttachmentsMap(incoming);
  // An id the file re-wrote into OPFS keeps its (new) file; every other old OPFS file goes.
  for(const [id, meta] of Object.entries(existing)){
    if(meta?.opfs && !incoming[id]?.opfs) await deleteAttachmentFile(id);
  }
}

export { extractProfileFields, mergeAttachmentsFromImport };
