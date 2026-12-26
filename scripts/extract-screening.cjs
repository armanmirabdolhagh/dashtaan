#!/usr/bin/env node
/**
 * scripts/extract-screening.cjs
 *   website/assets/screening-tools{,-ar}.js  ->  src/screening/screening.{fa,ar}.js
 *
 * The website's screening page holds 16 validated instruments (PHQ-9, GAD-7, FINDRISC, PSST, ISI,
 * 3IQ, IOF, 4Ds/endo, HMB, MRS, and the yes/no risk checklists). Their definitions already live as
 * a structured `TOOLS` object inside an IIFE in screening-tools.js — questions, options, bands,
 * cutoffs, the PHQ-9 self-harm index — so this does NOT re-type them. It evaluates the file's own
 * TOOLS literal and serialises it.
 *
 * WHY EVALUATE RATHER THAN PARSE. The object contains hundreds of Persian and Arabic strings with
 * quotes, ZWNJ and nested arrays. A regex parser would be a second implementation of JavaScript
 * object syntax and would fail silently on the first string containing a brace — the same class of
 * silent-loss bug the wiki extractor hit with its `open` attribute. Evaluating the literal is exact
 * by construction.
 *
 * WHAT IS AND IS NOT EXTRACTED. Only DATA: the tool definitions and the shared option scales. The
 * fifteen `build*Result` functions are interpretation LOGIC with clinical copy baked into HTML
 * strings; they are ported into the app deliberately and one at a time, not machine-translated —
 * a wrong screening verdict is a clinical error, not a rendering bug.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'website', 'assets');

// Slice one `var NAME = <literal>;` out of the IIFE by brace/bracket matching, so a brace inside a
// Persian string cannot end the slice early.
function sliceLiteral(src, name) {
  const start = src.indexOf(`var ${name} = `);
  if (start < 0) throw new Error(`${name} not found`);
  let i = src.indexOf('=', start) + 1;
  while (/\s/.test(src[i])) i++;
  const open = src[i];
  const close = open === '{' ? '}' : ']';
  let depth = 0, inStr = null, esc = false;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return src.slice(i, j + 1); }
  }
  throw new Error(`unterminated ${name}`);
}

// ---- HAND-SUPPLIED RESULT COPY (non-Persian locales) -------------------------------------------
// The seven tools below are mapped from the PERSIAN builder only (`fa only` in extract()): their
// result copy is a sequence of literals whose structure differs between locales, so the Arabic
// builder cannot be mapped by machine (see "WHY THE CUSTOM TOOLS..." below). Their Arabic result
// copy was supplied by the owner on 2026-09-13 (commit f27ae32b) and exists ONLY in the generated
// file, src/screening/screening.ar.js — not on the website.
//
// Before 2026-12-21 this script wrote that file from scratch, so any re-run (say, after editing a
// Persian question) silently deleted 248 lines of Arabic results, postpartum included, and the
// seven tools dropped out of the Arabic picker again — readyToolsFor() has no fallback. So, for a
// non-Persian locale ONLY, a tool the extractor cannot map keeps the block already in the generated
// file. Never for Persian: there a missing block means a website anchor stopped matching, and the
// designed outcome is that the tool is WITHHELD, not that stale copy is quietly reused.
//
// The carried copy is not re-checked against the website here. test/screening-hand-supplied.test.js
// holds it to the Persian block's SHAPE (same branches, same classes, same chain), so a Persian
// change that adds or removes a branch fails the suite until the Arabic is updated by hand.
const HAND_SUPPLIED_TOOLS = ['perinatal', 'endo', 'hmb', 'isi', 'threeiq', 'psst', 'cervical'];

function existingPerTool(locale) {
  const f = path.join(ROOT, 'src', 'screening', `screening.${locale}.js`);
  if (!fs.existsSync(f)) return {};
  const src = fs.readFileSync(f, 'utf8');
  const m = /export const PER_TOOL_RESULT = ([\s\S]*?);\nexport const /.exec(src);
  if (!m) throw new Error(`${f}: PER_TOOL_RESULT not found — refusing to guess, nothing written`);
  return JSON.parse(m[1]);
}

function extract(file, carried = {}) {
  const src = fs.readFileSync(file, 'utf8');
  // The shared option scales TOOLS references by identifier.
  const sandbox = {};
  for (const name of ['LIKERT4', 'LIKERT4_AR', 'YESNO']) {
    try { sandbox[name] = vm.runInNewContext(sliceLiteral(src, name)); } catch { /* not in this file */ }
  }
  // yes/no tools carry NO `options` of their own — the site resolves the scale by type at render
  // time (questionOptions()). Export it so the app can do the same instead of rendering no buttons.
  const yesnoScale = sandbox.YESNO || [];
  const selfHarmNote = (/var SELF_HARM_NOTE = ('|")([\s\S]*?)\1;/.exec(src) || [])[2] || '';
  const tools = vm.runInNewContext(`(${sliceLiteral(src, 'TOOLS')})`, sandbox);

  // The likert4 result copy, lifted VERBATIM out of buildLikert4Result rather than rewritten in
  // the app. A first pass invented its own wording here and the maintainers caught it: the website's copy is
  // the reviewed copy, and paraphrasing a screening result is a clinical edit, not a style choice.
  //
  // A sentence shown only for some answers is a NAMED variable on the website. It is read by that name and
  // cut from the body before the other strings are taken in order, so it can never shift them.
  const namedPattern = name => new RegExp(`var ${name} = '((?:[^'\\\\]|\\\\.)*)';`);
  const named = (body, name) => ((namedPattern(name).exec(body) || [])[1] || '').replace(/\\'/g, "'");
  const without = (body, ...names) => names.reduce((rest, name) => rest.replace(namedPattern(name), ''), body);
  const fn = src.slice(src.indexOf('function buildLikert4Result'));
  const likertBody = fn.slice(0, fn.indexOf('function buildIofResult'));
  const strs = [...without(likertBody, 'nearMsg').matchAll(/'((?:[^'\\]|\\.)*)'/g)]
    .map(m => m[1]).filter(x => x.length > 30);
  const likert4 = { aboveCutoff: strs[0] || '', nearCutoff: named(likertBody, 'nearMsg'), belowCutoff: strs[1] || '' };

  // ---- yes/no result rules -------------------------------------------------------------------
  // The eight yes/no tools do NOT share a result shape: cvd bands by count, breast/iof treat any
  // "yes" as one flat signal, thyroid filters by question group, perinatal and endo branch on
  // specific items, hmb is combinatorial with next-step lists. So this extracts only the three
  // whose logic is fully expressible as data, verbatim, and leaves the rest to be ported
  // individually. Encoding conditional clinical logic as a mini-DSL is how a screening tool starts
  // giving a subtly wrong verdict.
  // Comments are stripped BEFORE scanning for string literals: a prose comment containing an
  // apostrophe ("IOF's own guidance") otherwise opens a phantom string and the extractor walks off
  // into the surrounding code. That is exactly what the first run of this did.
  const stripComments = x => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const fnBody = name => {
    const i = src.indexOf('function ' + name);
    if (i < 0) return '';
    const j = src.indexOf('function build', i + 10);
    return stripComments(src.slice(i, j < 0 ? undefined : j));
  };
  // The copy is embedded in HTML concatenation, so tags are stripped and entities decoded — the app
  // renders React nodes, never innerHTML.
  const clean = x => stripAll(x, /<[^>]+>/g).replace(/&nbsp;/g, ' ')
    .replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const longStrings = body => [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)]
    .map(m => clean(m[1])).filter(x => x.length > 40);

  const iofBody = fnBody('buildIofResult');
  const iof = longStrings(without(iofBody, 'ageOnlyMsg'));
  const cvdBody = fnBody('buildCvdResult');
  const cvdMsgs = longStrings(without(cvdBody, 'majorMsg'));
  const yesno = {
    // ageOnlyMsg: shown when the only yes is the question in group 'age'.
    iof:    { shape: 'anyYes', emptyMsg: iof[0] || '', flaggedMsg: iof[1] || '', ageOnlyMsg: named(iofBody, 'ageOnlyMsg') },
    // breast's empty state is ONE string holding both the band label and the sentence
    // ('<span …>هیچ‌کدوم</span><p>الان …</p>'), so stripping tags glues them together. Split on the
    // span boundary before cleaning rather than after.
    breast: (() => {
      const body = fnBody('buildBreastResult');
      const raw = [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).filter(x => x.length > 40);
      const emptyRaw = raw.find(x => x.includes('qz-band')) || '';
      const parts = emptyRaw.split('</span>');
      return {
        shape: 'anyYes',
        overrideNote: clean(raw.find(x => !x.includes('qz-band')) || ''),
        emptyBandLabel: clean(parts[0] || ''),
        emptyMsg: clean(parts.slice(1).join(' ')),
      };
    })(),
    // cvd's three messages are in source order: <=1, <=3, else; the fourth string is the fixed
    // closing paragraph about IraPEN.
    cvd:    { shape: 'countBands',
              bands: [{ max: 1, cls: 'low', msg: cvdMsgs[0] || '' },
                      { max: 3, cls: 'moderate', msg: cvdMsgs[1] || '' },
                      { max: 99, cls: 'high', msg: cvdMsgs[2] || '' }],
              // Shown with the middle band when the only yes is a question in group 'major'.
              majorMsg: named(cvdBody, 'majorMsg'),
              extra: cvdMsgs[3] || '' },
  };
  // thyroid and uterine are ported as explicit functions in the app (Screening.jsx), not as a
  // shape — their logic is genuinely per-tool. Only their COPY is extracted, including the short
  // band-label fragments, so that every word the user sees is still the website's.
  // The display fragments live inside ONE concatenation building the band label:
  //   '<span class="qz-band qz-band-' + cls + '">' + toFa(n) + ' <fragment> ' + … + '</span>'
  // Isolating that statement first is what keeps group identifiers and CSS class names out.
  const bandLabelFragments = (body, marker) => {
    const i = body.indexOf(marker || 'qz-band qz-band-');
    if (i < 0) return [];
    // Start at the STATEMENT, not at the marker: the marker sits inside a string literal, so
    // slicing from it makes the first quote a CLOSING quote and every pair after it is offset by
    // one — which yields the code between the strings ("+ band +") instead of the text.
    const stmtStart = body.lastIndexOf('\n', i) + 1;
    const stmtEnd = body.indexOf(';', i);
    const stmt = body.slice(stmtStart, stmtEnd < 0 ? undefined : stmtEnd);
    return [...stmt.matchAll(/'((?:[^'\\]|\\.)*)'/g)]
      .map(m => clean(m[1]))
      // Must contain actual letters: the concatenation also yields markup residue like '">' once
      // tags are stripped, and group identifiers are ASCII-only.
      .filter(x => x && !x.includes('qz-band') && /[\u0600-\u06FF]/.test(x));
  };
  const allStrings = body => [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => clean(m[1]));
  const thyroidBody = fnBody('buildThyroidResult');
  const tStr = allStrings(thyroidBody);
  const tLong = tStr.filter(x => x.length > 40);
  const uterineBody = fnBody('buildUterineResult');
  const uStr = allStrings(uterineBody);
  const uLong = uStr.filter(x => x.length > 40);
  // Extracted copy wins; otherwise the hand-supplied block already in the generated file (empty
  // for Persian — see HAND_SUPPLIED_TOOLS). Placing at the same point keeps the key order, so an
  // unchanged re-run is byte-identical.
  const place = (id, value) => {
    if (value) perTool[id] = value;
    else if (carried[id]) perTool[id] = carried[id];
  };
  const perTool = {
    thyroid: {
      // The two band-label fragments, taken POSITIONALLY from the source's own concatenation
      // ("<span …>" + n + <hypo label> + n + <hyper label> + "</span>"). A first version picked them
      // by Persian keyword and produced an empty Arabic label — locale-specific heuristics do not
      // survive the second locale, and the ar bundle is where that shows up.
      // Pulled from the BAND-LABEL STATEMENT only, not from the whole function body. Scanning the
      // body picks up listFlagged(cfg, values, 'hypo') first and yields the GROUP IDENTIFIER as a
      // display label — which is what the previous two attempts did, and the test waved it through
      // because it only checked the field was non-empty.
      ...(() => {
        const f = bandLabelFragments(thyroidBody);
        return { hypoLabel: f[0] || '', hyperLabel: f[1] || '' };
      })(),
      hypoMsg: tLong[0] || '', hyperMsg: tLong[1] || '', noneMsg: tLong[2] || '',
    },
    uterine: {
      menoOverride: uLong[0] || '',
      intermenstrualNote: uLong[1] || '',
      riskMsg: uLong[2] || '',
      // Same positional reasoning as thyroid's labels above — not a keyword match.
      riskLabel: bandLabelFragments(uterineBody, 'qz-band-mild')[0] || '',
      // Same glued span+paragraph as breast: '<span …>هیچ عاملِ خطری نداری</span><p>الان …</p>'.
      // Split on the span boundary BEFORE cleaning, or the label runs into the sentence.
      ...(() => {
        const raw = [...uterineBody.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]);
        const emptyRaw = raw.find(x => x.includes('qz-band-low')) || '';
        const parts = emptyRaw.split('</span>');
        return { emptyLabel: clean(parts[0] || ''), emptyMsg: clean(parts.slice(1).join(' ')) };
      })(),
    },
  };
  // ---- perinatal (fa only) --------------------------------------------------------------------
  // Whooley items 0-1 + a help-wanted item + GAD-2 (items 3-4, their own 0-3 scale).
  //
  // Fields are matched by ANCHOR SUBSTRING, never by position. Position is what broke the first
  // attempt: the Arabic builder has five paragraphs where Persian has seven, so index N is a
  // different branch in each file. Anchors are checked below and the whole tool is dropped if any
  // one fails to match, so a reworded sentence on the website disables the tool rather than
  // silently shifting its copy.
  const perinatalFa = (() => {
    if (!/screening-tools\.js$/.test(file)) return null; // fa only
    const body = fnBody('buildPerinatalResult');
    const raw = [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]);
    const pick = anchor => clean(raw.find(x => x.includes(anchor)) || '');
    const out = {
      depLabel: (pick('نشونه‌های افسردگی') || '').replace(/^[^\u0600-\u06FF]+/, ''),
      depPositive: 'باید بررسی بشه', depNegative: 'دیده نشد',
      depYesMsg: pick('افسردگی پس از زایمان شایعه'),
      helpWantedClause: pick('دلت می‌خواد کمک بگیری'),
      phq9Suggestion: pick('PHQ-9 رو هم'),
      depNoMsg: pick('نشونهٔ نگران‌کننده‌ای نداد'),
      anxLabel: (pick('نمرهٔ اضطراب (') || '').replace(/^[^\u0600-\u06FF]+/, ''),
      anxOfSix: 'از ۶',
      anxHighMsg: pick('اضطراب پس از زایمان'),
      anxLowMsg: pick('نمرهٔ اضطرابت کمه'),
      bothClearMsg: pick('اگه هر زمان حس کردی حالت خوب نیست'),
    };
    // All-or-nothing: a missing anchor means the website changed and the mapping is no longer
    // trustworthy, so the tool is withheld rather than rendered with a blank branch.
    return Object.values(out).every(v => v && v.trim()) ? out : null;
  })();
  place('perinatal', perinatalFa);

  // ---- branched tools: endo (4Ds), hmb, isi (fa only) -----------------------------------------
  // These share ONE output shape — a set of branches, each a band title + lead + next-steps list,
  // plus the section headings above the lists. Only the branch RULE differs, and every rule stays
  // in the app as an explicit function (see Screening.jsx); nothing conditional is encoded here.
  //
  // Sliced PER BRANCH rather than scanned flat, so a sentence can never migrate between bands —
  // the failure that made perinatal's first attempt unusable.
  //
  // NOTHING HERE IS POSITIONAL, and the two generalisations below are why isi could join without
  // touching endo or hmb (verified: their generated output is byte-identical across the change):
  //
  //   * The BRANCH CLASSES are discovered in source order, not listed. endo and hmb happen to be
  //     high/moderate/low; isi is low/mild/moderate/high — four bands and a different vocabulary.
  //     A hard-coded list would have silently dropped isi's 'mild' branch, and a dropped branch
  //     does not look like a bug on screen: it looks like a neighbouring band's advice.
  //   * The HEADINGS are the literals carrying a <strong> tag, which is exactly how the website
  //     marks them, and each is attributed by WHICH list follows it in the same statement
  //     (flaggedListHtml(flagged) vs (nextSteps)). The first version filtered by string LENGTH
  //     instead; that worked for endo/hmb and would have taken isi's 'نمرهٔ کل:' score-line
  //     fragment for a heading.
  const branchedTool = fnName => {
    if (!/screening-tools\.js$/.test(file)) return null; // fa only
    const body = fnBody(fnName);
    if (!body) return null;
    // Sliced at each ASSIGNMENT's own position, never by looking the class up again: 3iq has TWO
    // branches with cls 'moderate' (stress and urge incontinence), so an indexOf on the class name
    // would return the first one twice and the second outcome's advice would vanish, replaced by a
    // duplicate of the first. A class is a colour here, not an identity.
    // `bandCls` in most builders, plain `band` in psst — the same variable under two names, so the
    // marker accepts both rather than psst getting a near-copy of this function.
    const marks = [...body.matchAll(/\bband(?:Cls)? = '([a-z]+)'/g)];
    if (!marks.length) return null;
    const branches = [];
    for (const mark of marks) {
      const cls = mark[1];
      const rest = body.slice(mark.index);
      const endIdx = Math.min(...['bandCls =', 'band =', 'var html ='].map(m => {
        const k = rest.indexOf(m, 10); return k < 0 ? rest.length : k;
      }));
      const strs = [...rest.slice(0, endIdx).matchAll(/'((?:[^'\\]|\\.)*)'/g)]
        .map(m => clean(m[1])).slice(1).filter(Boolean);   // [0] is the class; no length filter: it
      // dropped a short title («PMS متوسط تا شدید») and moved every line up one place (2026-12-24)
      if (strs.length < 3) return null;
      branches.push({ cls, title: strs[0], lead: strs[1], steps: strs.slice(2) });
    }
    // Attribute each <strong> heading to the list rendered beside it, rather than by order.
    const tail = body.slice(body.indexOf('var html ='));
    let flaggedHeading = '', stepsHeading = '';
    for (const stmt of tail.split('html +=')) {
      const h = /'[^']*<strong>([\s\S]*?)<\/strong>/.exec(stmt);
      if (!h) continue;
      if (/flaggedListHtml\(flagged\)/.test(stmt)) flaggedHeading = clean(h[1]);
      else if (/flaggedListHtml\(nextSteps\)/.test(stmt)) stepsHeading = clean(h[1]);
    }
    // A steps heading is required (all of these render next steps); a flagged heading is not —
    // isi has no flagged list, because its questions are graded rather than yes/no.
    if (!stepsHeading) return null;
    const heads = [flaggedHeading, stepsHeading];
    return { branches, flaggedHeading: heads[0], stepsHeading: heads[1] };
  };
  const endoFa = branchedTool('buildEndoResult');
  if (endoFa) {
    const endoBody = fnBody('buildEndoResult');
    endoFa.branches.find(b => b.cls === 'high').leadNoPeriodPain = named(endoBody, 'leadNoPeriodPain');
    endoFa.branches.find(b => b.cls === 'moderate').leadBloatingOnly = named(endoBody, 'leadBloatingOnly');
  }
  place('endo', endoFa);
  const hmbFa = branchedTool('buildHmbResult');
  place('hmb', hmbFa);
  const isiFa = branchedTool('buildIsiResult');
  place('isi', isiFa);
  const threeIqFa = branchedTool('buildThreeIqResult');
  place('threeiq', threeIqFa);
  const psstFa = branchedTool('buildPsstResult');
  place('psst', psstFa);

  // ---- cervical: a PRIORITY OVERRIDE CHAIN, not a band ladder (fa only) ------------------------
  // Eleven branches evaluated in order, each a hard override on everything beneath it — the website's
  // own comment says so. Only some of them set a band; the rest render a bare paragraph. That
  // asymmetry is content, not styling: the band reads «الان تست لازم نداری», so attaching it to
  // a branch that says she is due for a smear would put a flat contradiction on one screen.
  //
  // Walked as an ordered stream of assignments rather than sliced per branch, because a branch here
  // is identified by its POSITION in the chain and nothing else — there is no class to key on, and
  // three different branches would produce the identical key if there were.
  const cervicalFa = (() => {
    if (!/screening-tools\.js$/.test(file)) return null; // fa only
    const body = fnBody('buildCervicalResult');
    if (!body) return null;
    const branches = [];
    let pendingCls = null;
    // `band = null` in the declaration carries no quotes, so it cannot be mistaken for a branch.
    for (const m of body.matchAll(/band = '([a-z]+)'|msg = '((?:[^'\\]|\\.)*)'/g)) {
      if (m[1] !== undefined) { pendingCls = m[1]; continue; }
      branches.push({ cls: pendingCls, msg: clean(m[2]) });
      pendingCls = null;
    }
    const label = /qz-band-' \+ band \+ '">([^<]*)<\/span>/.exec(body);
    if (!branches.length || !label) return null;
    if (!branches.every(b => b.msg && b.msg.length > 20)) return null;
    return { chain: branches, bandLabel: clean(label[1]) };
  })();
  place('cervical', cervicalFa);

  // ---- WHY THE CUSTOM TOOLS ARE STILL NOT EXTRACTED -------------------------------------------
  // Tried and deliberately backed out (2026-09-01). Their copy is a sequence of literals with no
  // structural markers, so the only machine mapping available is POSITIONAL — and that does not
  // survive the second locale: buildPerinatalResult has SEVEN paragraphs in Persian and FIVE in
  // Arabic (1649 vs 1179 chars). The two builders differ in structure, not merely in wording, so
  // position N in one file is not the same branch as position N in the other.
  //
  // A positional guess would therefore ship a WRONG ARABIC RESULT for postpartum depression
  // screening — a user told her depression screen was negative when the sentence belonged to the
  // anxiety branch. That is not a rendering bug that shows up in review; it looks completely
  // normal on screen.
  //
  // These tools need their branches mapped explicitly, per locale, by someone reading both
  // builders — clinical work, done one tool at a time and checked, not inferred. Until then they
  // stay out of TOOLS_READY and are not listed in the app at all.
  return { tools, selfHarmNote, likert4, yesno, yesnoScale, perTool };
}

for (const [locale, file] of [['fa', 'screening-tools.js'], ['ar', 'screening-tools-ar.js']]) {
  const full = path.join(ASSETS, file);
  if (!fs.existsSync(full)) { console.log(`${locale}: ${file} missing — skipped`); continue; }
  // Persian carries nothing over: its blocks come from the website or are withheld.
  const carried = locale === 'fa' ? {} : existingPerTool(locale);
  const { tools, selfHarmNote, likert4, yesno, yesnoScale, perTool } = extract(full, carried);
  if (locale !== 'fa') {
    const lost = HAND_SUPPLIED_TOOLS.filter(id => carried[id] && !perTool[id]);
    if (lost.length) {
      console.error(`${locale}: would drop hand-supplied results for ${lost.join(', ')} — NOT written`);
      process.exitCode = 1;
      continue;
    }
  }
  // The PICKER copy comes from screening.html's own tool cards — the title and one-line
  // description a user sees before opening anything. Deliberately not cfg.title, which is the
  // instrument's formal name shown INSIDE the tool; the website distinguishes the two and so does
  // the app now.
  const cards = {};
  const pageFile = path.join(ROOT, 'website', locale, 'screening.html');
  if (fs.existsSync(pageFile)) {
    const page = fs.readFileSync(pageFile, 'utf8');
    for (const m of page.matchAll(/<button class="tool-card"([^>]*)>([\s\S]*?)<\/button>/g)) {
      const id = /data-tool="([^"]+)"/.exec(m[1]);
      if (!id) continue;
      const strip = x => stripAll(x, /<[^>]+>/g).replace(/\s+/g, ' ').trim();
      const h3 = /<h3>([\s\S]*?)<\/h3>/.exec(m[2]);
      const p = /<p>([\s\S]*?)<\/p>/.exec(m[2]);
      cards[id[1]] = { title: h3 ? strip(h3[1]) : '', desc: p ? strip(p[1]) : '' };
    }
  }
  const ids = Object.keys(tools);
  const questions = ids.reduce((n, k) => n + (tools[k].questions ? tools[k].questions.length : 0), 0);
  const banner = `// GENERATED by scripts/extract-screening.cjs from website/assets/${file} — DO NOT EDIT.\n`
    + `// The website is the source of truth for these instruments. Change them there and re-run:\n`
    + `//   node scripts/extract-screening.cjs\n//\n`
    + `// ${ids.length} tools, ${questions} questions. SELF_HARM_NOTE is the support text shown when\n`
    + `// PHQ-9 item 9 (selfHarmIndex) is answered positively — see Screening.jsx, which also\n`
    + `// reproduces the website's behaviour of pausing auto-advance so the note can be read.\n`;
  const body = `export const SELF_HARM_NOTE = ${JSON.stringify(selfHarmNote)};\n`
    + `export const LIKERT4_RESULT = ${JSON.stringify(likert4, null, 1)};\n`
    + `export const PER_TOOL_RESULT = ${JSON.stringify(perTool, null, 1)};\n`
    + `export const YESNO_SCALE = ${JSON.stringify(yesnoScale)};\n`
    + `export const YESNO_RESULT = ${JSON.stringify(yesno, null, 1)};\n`
    + `export const SCREENING_CARDS = ${JSON.stringify(cards, null, 1)};\n`
    + `export const SCREENING_TOOLS = ${JSON.stringify(tools, null, 1)};\n`;
  fs.mkdirSync(path.join(ROOT, 'src', 'screening'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src', 'screening', `screening.${locale}.js`), banner + body);
  console.log(`${locale}: ${ids.length} tools, ${questions} questions -> src/screening/screening.${locale}.js`);
}

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
