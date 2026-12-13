// Test loader for the Dashtan engine.
//
// The engine is now a real ES module (../src/engine.js) imported by both the app and these
// tests, so there's nothing to "extract" anymore — we just load the module. (Node 22 supports
// require() of an ES module that has no top-level await, which engine.js does not.)
//
// loadEngine() returns the module namespace: { analyze, detectThermalShift, sanitizeDays,
// sanitizeDeleted, mergeDays, migrateBackup, SCHEMA_VERSION, addISO, diff, setToday,
// doctorVisitDue, DOCTOR_VISIT_DUE_DAYS, ... } — the same shape the old text-slicing loader exposed.
const path = require('path');

function loadEngine() {
  return require(path.join(__dirname, '..', 'src', 'engine.js'));
}

module.exports = { loadEngine };
