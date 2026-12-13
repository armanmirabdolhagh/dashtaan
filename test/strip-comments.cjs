// A string-aware JS/JSX comment stripper for the source-reading guards.
//
// WHY THIS EXISTS. Several tests in this repo read `src/` and count identifiers or message keys.
// They must ignore COMMENTS, because this codebase comments heavily and those comments discuss the
// very identifiers being counted — `locale-wiring.test.js` and `i18n.test.js` have each failed on
// their own documentation.
//
// The obvious one-liner is wrong:
//
//     src.replace(/\/\*[\s\S]*?\*\//g, '')
//
// It found a `/*` inside a STRING in `tabs/DoctorPage.jsx` — `accept="image/*,.pdf"` — treated it
// as the start of a block comment, and blanked 3,440 characters of real code until the next `*/`.
// The i18n key guard then reported nine perfectly-used keys as orphans. A `//` inside a string
// (`https://…`) is the same trap for line comments.
//
// So this walks the source once, tracking whether it is inside a single-quoted, double-quoted or
// template string, and only treats `//` and `/*` as comment starts when it is not.
//
// KNOWN LIMITATION, stated rather than hidden: it does not track regex literals, so a regex
// containing an unbalanced quote (`/['"]/`) could desynchronise it. There is no such regex in
// `src/` today (checked), and the alternative is a real parser for a test helper. If a guard ever
// reports something bizarre, look here first.
//
// Newlines are preserved so line numbers in any failure message still line up with the file.

function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  let quote = null;          // "'" | '"' | '`' when inside a string
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];

    if (quote) {
      out += c;
      if (c === '\\') { out += next === undefined ? '' : next; i += 2; continue; }
      if (c === quote) quote = null;
      i++;
      continue;
    }

    if (c === "'" || c === '"' || c === '`') { quote = c; out += c; i++; continue; }

    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') i++;          // drop to end of line, keep the newline
      continue;
    }
    if (c === '/' && next === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n';            // keep line numbers aligned
        i++;
      }
      i += 2;
      continue;
    }

    out += c;
    i++;
  }
  return out;
}

module.exports = { stripComments };
