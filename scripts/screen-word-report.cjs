// Ranks screens by the words a user actually sees on them — the companion to
// copy-length-report.mjs, which measures one string at a time. "Too much text" is a property of a
// screen (how many cards stack up), not of a string, so this mounts the real <App/> in jsdom the
// way test/ui-smoke.test.js does, opens each screen, and counts visible words per screen and per
// top-level block.
//
// Usage (agent shell): ESBUILD_BINARY_PATH=<linux esbuild> node scripts/screen-word-report.cjs [--blocks]
// On the Mac: node scripts/screen-word-report.cjs [--blocks]
//
// LIMITS — read before quoting a number:
//   • jsdom has no layout. "Visible" means not removed by the hidden attribute, aria-hidden,
//     .sr-only, a closed <details>, or display:none/visibility:hidden as jsdom's cascade computes
//     it from index.css. It does NOT mean above the fold: a number here is the whole scrolled
//     screen, not the first viewport.
//   • Words depend on the seed: cards appear and disappear with cycle state. See SEEDS.
//   • A full-height day sheet covers the calendar behind a dark backdrop, but the calendar's words
//     are still counted on that row; read the sheet's own block in --blocks.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { createFakeIDB } = require('../test/fake-indexeddb.cjs');

const REPO = path.resolve(__dirname, '..');
const CSS = fs.readFileSync(path.join(REPO, 'src/index.css'), 'utf8');
const SHOW_BLOCKS = process.argv.includes('--blocks');
const SETTLE_MS = 60;

const SCREENS = [
  { name: 'calendar', clicks: [] },
  { name: 'day sheet (today)', clicks: ['@today'] },
  { name: 'day sheet (expanded)', clicks: ['@today', 'باز کردن کامل'] },
  { name: 'insights', clicks: ['تحلیل'] },
  { name: 'insights › full analysis', clicks: ['تحلیل', 'تحلیل کامل سیکل'] },
  { name: 'rest (games)', clicks: ['استراحت'] },
  { name: 'screening', clicks: ['غربالگری'] },
  { name: 'data', clicks: ['داده‌ها'] },
  { name: 'settings', clicks: ['تنظیمات'] },
  { name: 'notifications', clicks: ['اعلان‌ها'] },
];

// overdue: test/ui-smoke's seed — 3 bare periods in spring, so today is ~178 days into a cycle.
// rich-mid / rich-pms: six 29-day cycles with symptoms; today at cycle day 11 / day 27.
const SEEDS = ['overdue', 'rich-mid', 'rich-pms'];

// Runs inside the bundled harness; kept as source text so it shares the app's module graph.
const HARNESS = `
import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
import App from '../src/App.jsx'; import {store,_resetForTests} from '../src/storage.js';
import {addISO,todayISO} from '../src/date-core.js';
global.IS_REACT_ACT_ENVIRONMENT=true;

function seedDays(kind){
  const days={};
  if(kind==='overdue'){
    for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
    return days;
  }
  // six 29-day cycles, cramps on period days, PMS symptoms on the three days before each period.
  const lastStart=addISO(todayISO(),kind==='rich-pms'?-26:-10);
  for(let c=0;c<6;c++){
    const start=addISO(lastStart,-29*c);
    for(let i=0;i<5;i++) days[addISO(start,i)]={flow:i<2?'heavy':'medium',symptoms:i<2?['cramps','fatigue']:[],_m:1};
    if(c<5) for(let k=1;k<=3;k++) days[addISO(start,-k)]={symptoms:['bloating','irritability','headache'],_m:1};
  }
  return days;
}

const hidden=(el,win)=>{
  if(el.hasAttribute('hidden')||el.getAttribute('aria-hidden')==='true')return true;
  if(el.classList.contains('sr-only'))return true;
  const p=el.parentElement;
  if(p&&p.tagName==='DETAILS'&&!p.open&&el.tagName!=='SUMMARY')return true;
  const cs=win.getComputedStyle(el);
  return cs.display==='none'||cs.visibility==='hidden';
};
const WORD=/[\\p{L}\\p{N}]/u;
function visibleWords(node,win){
  if(node.nodeType===3) return node.textContent.split(/\\s+/).filter(w=>WORD.test(w)).length;
  if(node.nodeType!==1) return 0;
  const tag=node.tagName;
  if(tag==='SCRIPT'||tag==='STYLE'||tag==='svg'||tag==='SVG')return 0;
  if(hidden(node,win))return 0;
  let n=0; for(const c of node.childNodes)n+=visibleWords(c,win); return n;
}
const isChrome=el=>el.matches('header, .head, nav, .nav, h1.sr-only');
function label(el){
  const cls=(el.getAttribute('class')||'').split(/\\s+/).filter(Boolean).slice(0,2).join('.');
  const txt=(el.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40);
  return (el.tagName.toLowerCase()+(cls?'.'+cls:''))+' «'+txt+'»';
}
// A block is a stacked card. Wrappers are opened: a single-child wrapper always, and any block
// big enough to matter (>= SPLIT_WORDS) that holds several worded children, so a 150-word page
// div is reported as the cards inside it rather than as one line.
const SPLIT_WORDS=40;
function expand(el,win,depth){
  const kids=[...el.children].filter(c=>!hidden(c,win)).map(c=>[c,visibleWords(c,win)]).filter(([,w])=>w>0);
  const words=visibleWords(el,win);
  if(depth<10&&kids.length===1&&kids[0][1]===words) return expand(kids[0][0],win,depth+1);
  if(depth<10&&kids.length>1&&words>=SPLIT_WORDS) return kids.flatMap(([c])=>expand(c,win,depth+1));
  return [{label:label(el),words}];
}
function blocksOf(root,win){
  return [...root.children].filter(el=>!isChrome(el)&&!hidden(el,win)).flatMap(el=>expand(el,win,0)).filter(b=>b.words>0);
}

globalThis.__measure = async function({clicks, seed}){
  _resetForTests();
  await store.set({days:seedDays(seed),onboarded:true,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}});
  const root=createRoot(document.getElementById('root'));
  await act(async()=>{root.render(React.createElement(App));});
  await act(async()=>{await new Promise(r=>setTimeout(r,${SETTLE_MS}));});
  const missing=[];
  for(const t of clicks){
    let b;
    if(t==='@today'){const cells=[...document.querySelectorAll('.cell:not(.blank):not(.future)')]; b=cells[cells.length-1];}
    else b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(t)||(x.getAttribute('aria-label')||'').includes(t));
    if(!b){missing.push(t);continue;}
    act(()=>{b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
    await act(async()=>{await new Promise(r=>setTimeout(r,${SETTLE_MS}));});
  }
  const app=document.getElementById('root');
  const all=visibleWords(app,window);
  const chrome=[...app.querySelectorAll('header, .head, nav.nav')].reduce((s,el)=>s+visibleWords(el,window),0);
  const appEl=app.querySelector('.app')||app;
  const blocks=blocksOf(appEl,window);
  const cards=[...appEl.querySelectorAll('.card')].filter(el=>!hidden(el,window)&&!el.parentElement.closest('.card')).length;
  await act(async()=>{root.unmount();});
  return {all,chrome,content:all-chrome,blocks,cards,missing};
};
`;

function freshDom() {
  const dom = new JSDOM(`<!doctype html><head><style>${CSS}</style></head><body><div id="root"></div>`, { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  dom.window.confirm = () => { throw new Error('native confirm() called'); };
  global.confirm = dom.window.confirm;
  global.localStorage = dom.window.localStorage;
  globalThis.indexedDB = createFakeIDB().indexedDB;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
}

async function loadHarness() {
  freshDom();
  const out = await esbuild.build({
    stdin: { contents: HARNESS, resolveDir: path.join(REPO, 'test'), loader: 'jsx' },
    bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic',
    loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' },
  });
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  await esbuild.stop();
}

async function main() {
  await loadHarness();
  const rows = [];
  for (const seed of SEEDS) {
    for (const screen of SCREENS) {
      freshDom();
      const r = await globalThis.__measure({ clicks: screen.clicks, seed });
      rows.push({ seed, screen: screen.name, ...r });
    }
  }
  console.log('seed\tscreen\tcontentWords\tchromeWords\ttopCards\tmissingClicks');
  for (const r of [...rows].sort((a, b) => b.content - a.content)) {
    console.log(`${r.seed}\t${r.screen}\t${r.content}\t${r.chrome}\t${r.cards}\t${r.missing.join(',')}`);
  }
  if (!SHOW_BLOCKS) return;
  for (const r of rows) {
    console.log(`\n== ${r.seed} / ${r.screen} (${r.content} words) ==`);
    [...r.blocks].sort((a, b) => b.words - a.words).forEach((b) => console.log(`${b.words}\t${b.label}`));
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
