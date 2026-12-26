const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const file = path.join(ROOT, 'website', 'assets', 'screening-tools-en.js');
const src = fs.readFileSync(file, 'utf8');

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

const sandbox = {};
for (const name of ['LIKERT4', 'YESNO']) {
  try { sandbox[name] = vm.runInNewContext(sliceLiteral(src, name)); } catch (e) { console.error(e); }
}

const yesnoScale = sandbox.YESNO || ['Yes', 'No'];
const selfHarmMatch = /var SELF_HARM_NOTE = ('|")([\s\S]*?)\1;/.exec(src);
const selfHarmNote = selfHarmMatch ? selfHarmMatch[2] : "If you have thoughts of harming yourself or feel you would be better off dead, please take these feelings very seriously. You are not alone — reach out to a doctor, mental health professional, or crisis lifeline immediately.";

const tools = vm.runInNewContext(`(${sliceLiteral(src, 'TOOLS')})`, sandbox);

// Sentences shown only for some answers are read by name, as in extract-screening.cjs.
const namedPattern = name => new RegExp(`var ${name} = '((?:[^'\\\\]|\\\\.)*)';`);
const named = (body, name) => ((namedPattern(name).exec(body) || [])[1] || '').replace(/\\'/g, "'");
const without = (body, ...names) => names.reduce((rest, name) => rest.replace(namedPattern(name), ''), body);

const fnLikert = src.slice(src.indexOf('function buildLikert4Result'));
const likertBody = fnLikert.slice(0, fnLikert.indexOf('function buildIofResult'));
const strs = [...without(likertBody, 'nearMsg').matchAll(/'((?:[^'\\]|\\.)*)'/g)]
  .map(m => m[1]).filter(x => x.length > 30);
const likert4 = {
  aboveCutoff: strs[0] || "This score indicates clinically noticeable symptoms that warrant evaluation by a healthcare provider or mental health specialist.",
  nearCutoff: named(likertBody, 'nearMsg'),
  belowCutoff: strs[1] || "Your score is within the minimal range. If you are experiencing distress, consulting a healthcare provider is always encouraged."
};

const stripComments = x => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const fnBody = name => {
  const i = src.indexOf('function ' + name);
  if (i < 0) return '';
  const j = src.indexOf('function build', i + 10);
  return stripComments(src.slice(i, j < 0 ? undefined : j));
};

const clean = x => stripAll(x, /<[^>]+>/g).replace(/&nbsp;/g, ' ')
  .replace(/&laquo;/g, '“').replace(/&raquo;/g, '”').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const longStrings = body => [...body.matchAll(/'((?:[^'\\]|\\.)*)'/g)]
  .map(m => clean(m[1])).filter(x => x.length > 40);

const iofBody = fnBody('buildIofResult');
const iof = longStrings(without(iofBody, 'ageOnlyMsg'));
const cvdBody = fnBody('buildCvdResult');
const cvdMsgs = longStrings(without(cvdBody, 'majorMsg'));

const breastBody = fnBody('buildBreastResult');
const breastRaw = [...breastBody.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).filter(x => x.length > 40);
const breastEmptyRaw = breastRaw.find(x => x.includes('qz-band')) || '';
const breastParts = breastEmptyRaw.split('</span>');

const yesno = {
  iof: { shape: 'anyYes', emptyMsg: iof[0] || '', flaggedMsg: iof[1] || '', ageOnlyMsg: named(iofBody, 'ageOnlyMsg') },
  breast: {
    shape: 'anyYes',
    overrideNote: clean(breastRaw.find(x => !x.includes('qz-band')) || ''),
    emptyBandLabel: clean(breastParts[0] || 'No Red-Flag Symptoms Reported'),
    emptyMsg: clean(breastParts.slice(1).join(' ') || 'No immediate clinical breast red flags were reported.'),
  },
  cvd: {
    shape: 'countBands',
    bands: [
      { max: 1, cls: 'low', msg: cvdMsgs[0] || '' },
      { max: 3, cls: 'moderate', msg: cvdMsgs[1] || '' },
      { max: 99, cls: 'high', msg: cvdMsgs[2] || '' }
    ],
    majorMsg: named(cvdBody, 'majorMsg'),
    extra: cvdMsgs[3] || ''
  }
};

const thyroidMsgs = longStrings(fnBody('buildThyroidResult'));
const uterineBody = fnBody('buildUterineResult');

const uterineEmptyRaw = [...uterineBody.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1]).find(x => x.includes('qz-band-low')) || '';
const uterineParts = uterineEmptyRaw.split('</span>');

const perTool = {
  thyroid: {
    hypoLabel: "Hypothyroid Symptoms,",
    hyperLabel: "Hyperthyroid Symptoms",
    hypoMsg: thyroidMsgs[0] || '',
    hyperMsg: thyroidMsgs[1] || '',
    noneMsg: "No distinct thyroid symptom pattern was identified. If symptoms persist, a routine TSH blood test can rule out subclinical thyroid imbalances."
  },
  uterine: {
    menoOverride: "Any vaginal bleeding or spotting occurring after menopause (12+ months without periods) must always be evaluated promptly by a gynecologist. Please do not delay clinical consultation.",
    intermenstrualNote: "Light spotting around ovulation can be normal. But if bleeding between periods keeps happening, started recently, is heavy or comes with pelvic pain, book a gynecological check-up.",
    riskMsg: "Mention these risk factors to your gynecologist during your next routine exam.",
    riskLabel: "Clinical Risk Factors",
    emptyLabel: clean(uterineParts[0] || "No Abnormal Bleeding or Major Risk Factors"),
    emptyMsg: clean(uterineParts.slice(1).join(' ') || "No abnormal bleeding or major clinical risk factors were reported.")
  }
};

function extractBranched(fnName) {
  const body = fnBody(fnName);
  if (!body) return null;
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
      .map(m => clean(m[1])).slice(1).filter(Boolean);   // [0] is the class; a length filter dropped short titles
    if (strs.length < 3) return null;
    branches.push({ cls, title: strs[0], lead: strs[1], steps: strs.slice(2) });
  }
  const tail = body.slice(body.indexOf('var html ='));
  let flaggedHeading = '', stepsHeading = '';
  for (const stmt of tail.split('html +=')) {
    const h = /'[^']*<strong>([\s\S]*?)<\/strong>/.exec(stmt);
    if (!h) continue;
    if (/flaggedListHtml\(flagged\)/.test(stmt)) flaggedHeading = clean(h[1]);
    else if (/flaggedListHtml\(nextSteps\)/.test(stmt)) stepsHeading = clean(h[1]);
  }
  if (!stepsHeading) stepsHeading = "Recommended Next Steps:";
  return { branches, flaggedHeading, stepsHeading };
}

for (const name of ['endo', 'hmb', 'isi', 'threeiq', 'psst']) {
  const fnName = 'build' + name.charAt(0).toUpperCase() + name.slice(1) + 'Result';
  const b = extractBranched(fnName);
  if (b) perTool[name] = b;
  if (b && name === 'endo') {
    const endoBody = fnBody(fnName);
    b.branches.find(x => x.cls === 'high').leadNoPeriodPain = named(endoBody, 'leadNoPeriodPain');
    b.branches.find(x => x.cls === 'moderate').leadBloatingOnly = named(endoBody, 'leadBloatingOnly');
  }
}

const cervicalBody = fnBody('buildCervicalResult');
if (cervicalBody) {
  const branches = [];
  let pendingCls = null;
  for (const m of cervicalBody.matchAll(/band = '([a-z]+)'|msg = '((?:[^'\\]|\\.)*)'/g)) {
    if (m[1] !== undefined) { pendingCls = m[1]; continue; }
    branches.push({ cls: pendingCls, msg: clean(m[2]) });
    pendingCls = null;
  }
  const label = /qz-band-' \+ band \+ '">([^<]*)<\/span>/.exec(cervicalBody);
  if (branches.length && label) {
    perTool.cervical = { chain: branches, bandLabel: clean(label[1]) };
  }
}

const cards = {};
const pageFile = path.join(ROOT, 'website', 'en', 'screening.html');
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

const banner = `// GENERATED by scripts/extract_screening_en.cjs from website/assets/screening-tools-en.js — DO NOT EDIT.\n`
  + `// The website is the source of truth for these instruments.\n//\n`
  + `// ${ids.length} tools, ${questions} questions.\n`;

const body = `export const SELF_HARM_NOTE = ${JSON.stringify(selfHarmNote)};\n`
  + `export const LIKERT4_RESULT = ${JSON.stringify(likert4, null, 1)};\n`
  + `export const PER_TOOL_RESULT = ${JSON.stringify(perTool, null, 1)};\n`
  + `export const YESNO_SCALE = ${JSON.stringify(yesnoScale)};\n`
  + `export const YESNO_RESULT = ${JSON.stringify(yesno, null, 1)};\n`
  + `export const SCREENING_CARDS = ${JSON.stringify(cards, null, 1)};\n`
  + `export const SCREENING_TOOLS = ${JSON.stringify(tools, null, 1)};\n`;

fs.writeFileSync(path.join(ROOT, 'src', 'screening', 'screening.en.js'), banner + body);
console.log(`en: ${ids.length} tools, ${questions} questions -> src/screening/screening.en.js`);

// Removes every match, repeating until none is left: one pass can leave a new match behind
// ("<<b>b>" -> "<b>"), so a single replace is not a complete strip.
function stripAll(s, re) { let prev; do { prev = s; s = s.replace(re, ''); } while (s !== prev); return s; }
