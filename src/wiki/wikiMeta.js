// Pure, no-React article metadata helpers for Wiki.jsx (2026-09-02) — same "leaf module" reasoning
// as src/screening/screeningMeta.js: importable directly by a plain node:test file with no
// esbuild/jsdom needed, since this is a data question, not a rendering one.
//
// This is an APP-side overlay, not a change to wiki.fa.js/ar.js/wiki.groups.js: all three are
// GENERATED from the website (see their own "DO NOT EDIT" headers) and re-running
// scripts/extract-wiki.cjs would silently wipe anything added there by hand.

// Flattens one article's real prose into a single string for a word count — title, lead, every
// question, every answer paragraph's actual text (not the block/line/run structure itself), and
// citation labels. Mirrors test/wiki-content.test.js's own `flat()` helper, which already proved
// this is the right shape to walk for "does this article's real text still look intact" checks;
// reused here for the same reason, not re-derived.
function articleText(article) {
  const parts = [article.title || '', article.lead || ''];
  for (const it of article.items || []) {
    parts.push(it.q || '');
    for (const block of it.a || []) {
      for (const line of block.lines || []) {
        parts.push(line.map(run => run.t || '').join(''));
      }
    }
  }
  return parts.join(' ');
}

// Persian word-splitting on whitespace is a reasonable approximation — the script doesn't use
// inter-word spacing differently from Latin text for this purpose, unlike, say, Chinese/Japanese,
// where a word count would need real segmentation. Filters empty strings from repeated whitespace.
function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

// ~180 words/minute (2026-09-02) — a conservative reading speed for health content someone is
// reading carefully rather than skimming, not the ~250 wpm figure sometimes cited for casual
// reading; this is a stated ESTIMATE, not a measured one, same honesty bar
// `estimateMinutes` in screeningMeta.js holds itself to. Rounded to the nearest whole minute with
// a 1-minute floor so a short article never claims "0 minutes".
const WORDS_PER_MINUTE = 180;

export function estimateReadMinutes(article) {
  const words = wordCount(articleText(article));
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export { articleText, wordCount };
