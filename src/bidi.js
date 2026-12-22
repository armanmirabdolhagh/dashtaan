// Bidi isolation of Latin runs inside right-to-left text (2026-12-21).
//
// THE BUG. In an RTL paragraph a Latin run that contains neutrals (spaces, slashes, parentheses) is
// reordered by the Unicode bidi algorithm once a line wrap falls inside it: at 360 px the EC guide's
// «لیوونورجیستریل (Levonorgestrel / Plan B / NorLevo)» rendered as "(/ Levonorgestrel / Plan B" on one
// line and "NorLevo)" on the next. The parentheses and slashes take the paragraph's RTL direction because
// nothing tells the renderer they belong to the Latin words between them.
//
// THE FIX, AT RENDER TIME. Each Latin run, with the slashes/spaces inside it and its enclosing
// parentheses, is wrapped in FIRST STRONG ISOLATE (U+2068) … POP DIRECTIONAL ISOLATE (U+2069), so the
// renderer lays it out as one LTR unit. The source strings are NEVER edited: their bytes carry the
// clinical/native review record (the clinical-copy review list), and isolation is a property of how a
// string is drawn, not of what it says. The marks are invisible and add no width.
//
// Only in an RTL locale (fa, ar, ur, ps): an LTR paragraph lays Latin out correctly already, and a string
// with no Latin letter is returned as the same string.
import { getLocale, isRtl } from './locale-core.js';

export const FSI = '\u2068';
export const PDI = '\u2069';

// A RUN starts at a Latin letter and runs through Latin letters, ASCII digits and NEUTRALS (spaces,
// punctuation, symbols: «/», «-», «—», «+», «.», brackets…) up to the last Latin letter or digit before the
// next right-to-left letter, Arabic-Indic digit or line break. Neutrals are absorbed on purpose: two
// isolates with a neutral between them would put that neutral back into the RTL flow and swap the two
// halves («Teede et al. 2023 — International …» must stay one unit). Sentence punctuation after the last
// Latin character stays outside.
// Its enclosing brackets come with it when they belong to it: «(Levonorgestrel / Plan B / NorLevo)»
// whole, and a bracket the run itself leaves open is closed from just outside it. Never one bracket alone.
const LATIN = /[A-Za-z\u00C0-\u024F]/;
const STRONG_END = /[A-Za-z0-9\u00C0-\u024F]/;
const NEUTRAL = /[\p{Zs}\p{P}\p{S}0-9]/u;
const PAIRS = { '(': ')', '[': ']' };

function runs(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    if (!LATIN.test(text[i])) continue;
    let last = i;
    let k = i + 1;
    for (; k < text.length; k++) {
      const c = text[k];
      if (STRONG_END.test(c)) last = k;
      else if (c === '\n' || !NEUTRAL.test(c)) break;
    }
    let s = i, e = last;
    const core = text.slice(s, e + 1);
    for (const [o, c] of Object.entries(PAIRS)) {
      const open = core.split(o).length - 1, close = core.split(c).length - 1;
      if (open > close && text[e + 1] === c) e++;
      else if (close > open && text[s - 1] === o) s--;
      else if (open === close && text[s - 1] === o && text[e + 1] === c) { s--; e++; }
    }
    out.push([s, e]);
    i = e;
  }
  return out;
}

/** `text` with every Latin run isolated, in an RTL locale; otherwise `text` itself. Idempotent. */
export function isolateLatin(text, locale = getLocale()) {
  if (typeof text !== 'string' || !isRtl(locale) || text.includes(FSI) || !LATIN.test(text)) return text;
  let out = '', at = 0;
  for (const [s, e] of runs(text)) { out += text.slice(at, s) + FSI + text.slice(s, e + 1) + PDI; at = e + 1; }
  return out + text.slice(at);
}

// Keys that are data, not drawn text, and must keep their exact bytes: a link target, an id, a self-check
// tier's key, and its `color` (a CSS token, «var(--warning)», drawn as the tier's side rule).
const NOT_TEXT = new Set(['href', 'id', 'key', 'color']);

/**
 * A copy of a content object (a guide, a self-check, a wiki article) with every drawn string isolated,
 * for the renderer to read instead of the original. The original is not touched. Non-RTL: the object itself.
 */
export function isolateLatinDeep(value, locale = getLocale()) {
  if (!isRtl(locale)) return value;
  const walk = v => {
    if (typeof v === 'string') return isolateLatin(v, locale);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      const out = {};
      for (const [k, x] of Object.entries(v)) out[k] = NOT_TEXT.has(k) ? x : walk(x);
      return out;
    }
    return v;
  };
  return walk(value);
}
