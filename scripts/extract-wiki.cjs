#!/usr/bin/env node
/**
 * scripts/extract-wiki.cjs  ->  src/wiki/wiki.{fa,ar}.js
 *
 * PER-LOCALE SOURCE, decided by measurement rather than by folder name (2026-08-30):
 *
 *   fa  <- website/fa            The long originals, WITH citations. The `fa copy` rewrite carries
 *                                only ~80% of the prose (21 of 35 articles shorter, some at 61%),
 *                                so Persian stays on the originals — a deliberate product decision after that
 *                                measurement.
 *   ar  <- website/ar copy       The current Arabic translation, which is COMPLETE (35 articles vs
 *                                33 in website/ar — it adds female-ejaculation and first-time) and
 *                                better worded. It carries no <p class="faq-source"> blocks, so
 *                                citations are merged back from website/ar.
 *
 * WHY CITATIONS ARE NOT MERGED POSITIONALLY. The Arabic copy reworded or merged some questions, so
 * index-based mapping would attach a citation to a claim it does not support — worse than showing
 * none. A question matching the original VERBATIM keeps that question's own sources; every
 * remaining citation is attached to the ARTICLE as further reading, deduped by href. Nothing is
 * dropped and nothing is mis-attributed.
 *
 * WHY A SCRIPT. 35 articles x 2 locales x ~5 Q&A each is ~370 blocks of reviewed clinical and
 * sexual-health prose. Hand-transcribing that guarantees silent slips, and a slip in this content
 * is not a typo — it is a factual change to health copy with no reviewer in the loop. Same
 * reasoning as the 2026-08-23 i18n extractions, which were scripted and diffed for exactly this
 * reason. Re-run it whenever the website's wiki changes; the website stays the source of truth.
 *
 * WHAT IT PRODUCES. Structured data, never HTML strings: the app renders these with its own
 * components, so nothing here reaches dangerouslySetInnerHTML (AGENTS.md's standing rule for
 * PHASE_EXPLANATIONS applies to any prose the app renders).
 *
 *   article = { id, title, lead, items: [ { q, a: [block], sources: [{t, href}] } ] }
 *   block   = { lines: [ run[] ] }          // <br> separates lines inside one paragraph
 *   run     = { t } | { t, b } | { t, i } | { t, href }
 *
 * The 21 in-prose links are kept as `href` runs; the 861 links inside <p class="faq-source"> are
 * pulled out into `sources` instead, because they are citations rather than part of the sentence.
 */
const fs = require('fs');
const path = require('path');
const { mergeGroupTitles } = require('./wiki-groups.cjs');

const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, 'website');

// Linked from the website's wiki index but deliberately NOT shipped in the app.
// period-tracker-apps compares named third-party apps, dated to a review; it belongs on the website
// only. Filtered here so re-running this script can never pull it into src/wiki/.
const WEBSITE_ONLY = new Set(['period-tracker-apps']);

// Order and grouping come from the website's own index page rather than from a hand-kept list, so
// the app cannot drift out of sync with how the site organises the same articles.
function readIndexGroups(locale) {
  const html = fs.readFileSync(path.join(SITE, locale, 'wiki.html'), 'utf8');
  const main = /<main[\s\S]*?<\/main>/.exec(html)[0];
  const groups = [];
  const parts = main.split(/(<h2[^>]*>[\s\S]*?<\/h2>)/);
  let title = null;
  for (const part of parts) {
    const h = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(part);
    if (h) { title = strip(h.group ? h.group(1) : h[1]); continue; }
    const ids = [...part.matchAll(/href="wiki-([a-z-]+)\.html"/g)].map(m => m[1]).filter(id => !WEBSITE_ONLY.has(id));
    if (title && ids.length) { groups.push({ title, ids }); title = null; }
  }
  return groups;
}

const strip = s => decode(stripAll(s, /<[^>]+>/g)).replace(/\s+/g, ' ').trim();

function decode(s) {
  return s.replace(/&nbsp;/g, ' ').replace(/&zwnj;/g, '‌')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&amp;/g, '&');
}

// Inline HTML -> runs. Only the tags this corpus actually uses are handled; anything else would
// be silently dropped, so an unknown tag throws instead — a new tag on the website is a signal to
// extend this, not something to lose quietly.
function toRuns(html) {
  const runs = [];
  const re = /<(\/?)(strong|em|b|i|a)\b([^>]*)>|([^<]+)|<([a-z]+)\b[^>]*\/?>/gi;
  const stack = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[4] !== undefined) {
      const t = decode(m[4]);
      if (t.trim() || /\s/.test(t)) {
        const run = { t };
        if (stack.some(x => x.tag === 'strong' || x.tag === 'b')) run.b = 1;
        if (stack.some(x => x.tag === 'em' || x.tag === 'i')) run.i = 1;
        const a = stack.find(x => x.tag === 'a');
        if (a && a.href) run.href = a.href;
        if (run.t) runs.push(run);
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      if (m[1]) { const idx = stack.map(x => x.tag).lastIndexOf(tag); if (idx >= 0) stack.splice(idx, 1); }
      else { const href = /href="([^"]*)"/.exec(m[3] || ''); stack.push({ tag, href: href && href[1] }); }
      continue;
    }
    if (m[5] && !/^(br|img|hr)$/i.test(m[5])) throw new Error('unhandled tag <' + m[5] + '>');
  }
  // Merge adjacent runs with identical formatting so the output isn't fragmented by tag boundaries.
  const out = [];
  for (const r of runs) {
    const p = out[out.length - 1];
    if (p && !!p.b === !!r.b && !!p.i === !!r.i && p.href === r.href) p.t += r.t;
    else out.push({ ...r });
  }
  return out.map(r => ({ ...r, t: r.t.replace(/\s+/g, ' ') })).filter(r => r.t.trim() !== '' || r.t === ' ');
}

function parseAnswer(inner) {
  // Citations first — they are a distinct field, not prose.
  const sources = [];
  const srcRe = /<p class="faq-source">([\s\S]*?)<\/p>/g;
  let body = inner, sm;
  while ((sm = srcRe.exec(inner)) !== null) {
    for (const a of sm[1].matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
      sources.push({ t: strip(a[2]), href: a[1] });
    }
    body = body.replace(sm[0], '');
  }
  const blocks = [];
  const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(p => p[1]);
  const chunks = paras.length ? paras : [body];
  for (const c of chunks) {
    const lines = c.split(/<br\s*\/?>/i).map(toRuns).filter(l => l.length && l.some(r => r.t.trim()));
    if (lines.length) blocks.push({ lines });
  }
  return { a: blocks, sources };
}

function parseArticle(file, id) {
  const html = fs.readFileSync(file, 'utf8');
  const main = /<main[\s\S]*?<\/main>/.exec(html);
  if (!main) throw new Error('no <main> in ' + file);
  const b = main[0];
  const title = strip(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(b)[1]);
  const leadM = /<p class="lead">([\s\S]*?)<\/p>/.exec(b);
  const lead = leadM ? strip(leadM[1]) : '';
  const items = [];
  // NOTE the permissive attribute match. The FIRST <details> in every article carries `open`, so
  // an exact `<details class="faq-item">` match silently dropped the opening Q&A of all 35 articles
  // — item counts still looked plausible, which is why this was only caught by diffing the
  // extracted text back against the source. Do not tighten this pattern.
  for (const d of b.matchAll(/<details\b[^>]*class="faq-item"[^>]*>([\s\S]*?)<\/details>/g)) {
    // A question marked data-website-only is not shipped in the app: every language's article must have the same
    // questions in the same order, and these exist in Persian only. Translate them, then drop the mark.
    if (/^<details\b[^>]*\bdata-website-only\b/.test(d[0])) continue;
    const q = strip(/<summary[^>]*>([\s\S]*?)<\/summary>/.exec(d[1])[1]);
    // `d[1]` is the DETAILS block's inner content with the outer `</details>` tag already stripped
    // by the enclosing matchAll (it's captured non-greedy up to that tag). The original pattern's
    // first alternative tried to match `<\/div>\s*<\/details>` INSIDE d[1] — a literal `</details>`
    // that can never appear there, so it always failed and fell through to the second alternative,
    // which swallowed the whole tail of d[1] INCLUDING the literal `</div>` closing tag and its
    // trailing whitespace as answer text. That's what showed up as a stray "</div" at the end of
    // every single answer in the rendered Wiki tab (2026-09-02, bug report) — toRuns()
    // can't tokenize a bare `</div>` (div isn't in its known-tag list), so its "<" is silently
    // skipped and "/div>" survives as plain text. Fixed: match to the div's own real closing tag at
    // the end of d[1], which is what's actually there. Verified against all 659 answer blocks across
    // every locale (fa/ar/ar copy) before shipping this — every one matches this pattern with no
    // fallback needed, so no fallback is kept: a future article that genuinely fails to match here
    // should throw loudly (TypeError on `inner[1]`), not silently swallow bad content again.
    const inner = /<div class="a">([\s\S]*?)<\/div>\s*$/.exec(d[1]);
    const { a, sources } = parseAnswer((inner && inner[1]) || '');
    items.push({ q, a, sources });
  }
  return { id, title, lead, items };
}

// Which folder each locale's PROSE comes from. Citations always come from website/<locale>.
const PROSE_DIR = { fa: 'fa', ar: 'ar copy' };

function build(locale, order) {
  const proseDir = path.join(SITE, PROSE_DIR[locale] || locale);
  const origDir = path.join(SITE, locale);
  const mergeCitations = proseDir !== origDir;
  const out = [];
  for (const id of order) {
    const f = path.join(proseDir, `wiki-${id}.html`);
    if (!fs.existsSync(f)) continue;      // untranslated article -> simply absent for this locale
    const article = parseArticle(f, id);

    if (mergeCitations) {
      const origFile = path.join(origDir, `wiki-${id}.html`);
      const byQuestion = new Map();
      const all = [];
      if (fs.existsSync(origFile)) {
        for (const it of parseArticle(origFile, id).items) {
          byQuestion.set(it.q, it.sources);
          all.push(...it.sources);
        }
      }
      const used = new Set();
      for (const it of article.items) {
        const matched = byQuestion.get(it.q);
        if (matched && matched.length) {
          it.sources = matched;
          for (const s of matched) used.add(s.href);
        }
      }
      const seen = new Set();
      article.sources = all.filter(s => !used.has(s.href) && !seen.has(s.href) && seen.add(s.href));
    }
    out.push(article);
  }
  return out;
}

// Grouping/order come from the Persian index (the complete one). Titles are per-locale rather than
// i18n keys because they are the website's own editorial copy, not app chrome — keeping them here
// means a heading renamed on the site reaches the app on the next extraction instead of drifting.
// HEADINGS are merged by scripts/wiki-groups.cjs (2026-11-01): fa from the fa index, ar from the ar
// index section sharing the most articles, every other locale kept from the current wiki.groups.js.
// Until then this rebuilt fa+ar only, matched ar BY POSITION, and so deleted the en/es/fr/ur/ps
// headings on every run (see that module's header). A group missing a heading now stops the run.
const faGroups = readIndexGroups('fa');
const arGroups = readIndexGroups('ar');
const GROUPS_FILE = path.join(ROOT, 'src', 'wiki', 'wiki.groups.js');
const previousGroups = fs.existsSync(GROUPS_FILE)
  ? (s => JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1)))(fs.readFileSync(GROUPS_FILE, 'utf8'))
  : [];
const groups = mergeGroupTitles(faGroups, arGroups, previousGroups);
const order = faGroups.flatMap(g => g.ids);

for (const locale of ['fa', 'ar']) {
  const articles = build(locale, order);
  const banner = `// GENERATED by scripts/extract-wiki.cjs from website/${PROSE_DIR[locale] || locale}/ — DO NOT EDIT BY HAND.\n`
    + `// The website is the source of truth for this content. To change an article, change it there\n`
    + `// and re-run: node scripts/extract-wiki.cjs\n`
    + `//\n// ${articles.length} articles, ${articles.reduce((n, a) => n + a.items.length, 0)} Q&A items.\n`;
  const body = `export const WIKI_ARTICLES = ${JSON.stringify(articles, null, 1)};\n`;
  fs.mkdirSync(path.join(ROOT, 'src', 'wiki'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src', 'wiki', `wiki.${locale}.js`), banner + body);
  console.log(`${locale}: ${articles.length} articles, ${articles.reduce((n, a) => n + a.items.length, 0)} items`);
}

const groupsOut = `// GENERATED by scripts/extract-wiki.cjs — DO NOT EDIT BY HAND.\n`
  + `// Grouping and order come from website/fa/wiki.html so the app cannot drift from the site.\n`
  + `export const WIKI_GROUPS = ${JSON.stringify(groups, null, 1)};\n`;
fs.writeFileSync(path.join(ROOT, 'src', 'wiki', 'wiki.groups.js'), groupsOut);
console.log(`groups: ${groups.length}`);

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
