// Mirrors TOOLS_READY in src/tabs/Screening.jsx. Kept as a tiny CJS shim because the tab is ESM
// with JSX and these vectors are pure data checks that should not need an esbuild bundle. The
// vector below asserts the two lists agree, so this copy cannot drift.
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tabs', 'Screening.jsx'), 'utf8');
const m = /const TOOLS_READY = \[([^\]]*)\]/.exec(src);
const TOOLS_READY = m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
module.exports = { TOOLS_READY };
