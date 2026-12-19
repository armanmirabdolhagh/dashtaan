// The list of scoreable screening tools, for pure data checks that should not need an esbuild
// bundle. Since 2026-12-16 the ONE copy is SCREENING_RESULT_TOOL_IDS in
// src/screening/screeningResults.js (the saved-results sanitizer validates toolId against it), and
// Screening.jsx's TOOLS_READY is built from it. This shim reads the literal there and fails loudly
// if Screening.jsx ever stops deriving from it, so the two cannot drift.
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'screening', 'screeningResults.js'), 'utf8');
const m = /SCREENING_RESULT_TOOL_IDS = Object\.freeze\(\[([^\]]*)\]\)/.exec(src);
if (!m) throw new Error('screening-ready.cjs: SCREENING_RESULT_TOOL_IDS literal not found in screeningResults.js');
const TOOLS_READY = m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
const tab = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Screening.jsx'), 'utf8');
if (!/const TOOLS_READY = \[\.\.\.SCREENING_RESULT_TOOL_IDS\]/.test(tab)) {
  throw new Error('screening-ready.cjs: Screening.jsx no longer builds TOOLS_READY from SCREENING_RESULT_TOOL_IDS');
}
module.exports = { TOOLS_READY };
