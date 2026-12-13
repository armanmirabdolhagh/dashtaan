// Regression test for the 2026-08-22 data-loss fix: re-running onboarding (Settings' «شروع مجدد»
// pill, or any other path that lands on `!onboarded` with real data already on disk) must never
// wipe `days`. Before the fix, App.jsx's onComplete unconditionally did
// `saveAll({days:seedDays, ...writes})`, and `days` is a REPLACE not a merge — so finishing
// onboarding a second time silently overwrote months of real logged history with just the 1-6
// dates re-answered in the flow. See App.jsx's onComplete comment for the full trace.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

async function runScenario(clicks) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.requestAnimationFrame = cb => setTimeout(cb, 0);
  dom.window.confirm = () => true;
  global.confirm = () => true;
  global.localStorage = dom.window.localStorage;
  global.localStorage.clear();
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });

  const entry = `
    import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
    import App from '../src/App.jsx'; import {store} from '../src/storage.js';
    global.IS_REACT_ACT_ENVIRONMENT=true;
    // Real pre-existing history — 3 complete cycles, same shape ui-smoke.test.js uses elsewhere —
    // present BEFORE onboarding is (re-)shown, exactly like a user who taps «شروع مجدد».
    const days={}; for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
    await store.set({days,onboarded:false,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}});
    const root=createRoot(document.getElementById('root'));
    await act(async()=>{root.render(React.createElement(App));});
    await act(async()=>{await new Promise(r=>setTimeout(r,50));});
    const clicks=${JSON.stringify(clicks)};
    for(const t of clicks){
      const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(t)||(x.getAttribute('aria-label')||'').includes(t));
      if(!b) throw new Error('button not found: '+t);
      act(()=>{b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
      await act(async()=>{await new Promise(r=>setTimeout(r,10));});
    }
    await act(async()=>{await new Promise(r=>setTimeout(r,80));});
    const saved=await store.get();
    globalThis.__uiTestResult={
      onboarded: saved && saved.onboarded,
      dayCount: saved && saved.days ? Object.keys(saved.days).length : 0,
      hasOriginalDay: !!(saved && saved.days && saved.days['2026-04-01']),
    };
    await act(async()=>{root.unmount();});
  `;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' } });
  delete globalThis.__uiTestResult;
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  return globalThis.__uiTestResult;
}

test('re-running onboarding with real days already on disk preserves them instead of replacing with the freshly-seeded period', async () => {
  const r = await runScenario(['هیچ‌کدوم', 'هیچ‌کدوم از اینها', 'یادم نیست — بعداً ثبت می‌کنم', 'نمی‌دونم', 'فقط می‌خوام بدنم رو بشناسم', 'شروع کنیم']);
  assert.equal(r.onboarded, true, 'finishing onboarding must still persist onboarded:true');
  assert.equal(r.dayCount, 15, 'all 15 pre-existing logged days must survive re-onboarding, not be replaced by the 1-6 freshly-seeded ones');
  assert.equal(r.hasOriginalDay, true, 'the original real logged day must still be present, byte for byte');
});
