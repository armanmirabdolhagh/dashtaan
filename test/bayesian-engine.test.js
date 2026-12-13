// OBSOLETE 2026-08-30 — intentionally left with no tests.
//
// This file covered src/expert/, the Bayesian clinical assistant, removed from the app entirely
//The directory now lives in scratch-archive/, untracked.
//
// It resolved its target with path.join(..., 'src', 'expert', ...) rather than a literal 'expert/'
// import path, which is why a grep for the directory name did not find it — the full test run did.
// Worth remembering when removing any module: search for the constructed path too, not just the
// import string.
//
// The single guard that the removal HOLDS lives in test/expert-storage-decoy.test.js.
// Safe to delete for real from a normal shell, along with scratch-archive/.
