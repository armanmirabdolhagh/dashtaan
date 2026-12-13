// OBSOLETE 2026-08-30 — intentionally left with no tests.
//
// This file covered src/expert/, the Bayesian clinical assistant, which was removed from the app
// entirely. The directory now lives in scratch-archive/, untracked.
//
// The file is a stub rather than a deletion for one practical and one deliberate reason: the
// sandbox mount blocks unlink, so a "delete" here is really an empty file; and leaving a named
// marker makes the removal legible to anyone who greps for the old coverage and finds nothing.
// The single guard that the removal HOLDS lives in test/expert-storage-decoy.test.js — one place,
// not three overlapping ones.
//
// Safe to delete for real from a normal shell, along with scratch-archive/.
