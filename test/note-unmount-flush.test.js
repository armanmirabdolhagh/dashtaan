// Regression test for the 2026-08-22 data-loss fix in components.jsx's DayEditor note field.
//
// Bug: typing a note debounce-schedules a save 600ms later; the unmount cleanup effect used to
// only clearTimeout() that pending save (cancelling it) rather than flushing it, despite its own
// comment claiming "any pending timer is flushed on unmount". Unmounting within the 600ms window
// (switching day-tabs, closing the editor, the 60s-hidden re-lock) silently discarded the note.
//
// This mounts the real <App/> (same technique as ui-smoke.test.js), opens a day, types into the
// note field, and immediately switches tabs (unmounting DayEditor) BEFORE the debounce would have
// fired on its own — then reloads the persisted profile from the in-memory store and asserts the
// note survived. A negative control (re-cancelling the flush) is not run here to keep this file
// small; the fix's own inline comment documents the reasoning and the flush is a two-line diff.
const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const esbuild = require('esbuild');
const { closeEsbuildSockets } = require('./test-harness-leak-fixes.cjs');

after(closeEsbuildSockets);

test('DayEditor note: typing then unmounting before the 600ms debounce fires does not lose the note', async () => {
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
    import {setToday} from '../src/date-core.js';
    setToday('2026-08-22');
    global.IS_REACT_ACT_ENVIRONMENT=true;
    const days={}; for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
    days['2026-08-05']={flow:'medium',symptoms:[],_m:1};
    await store.set({days,onboarded:true,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}});
    const root=createRoot(document.getElementById('root'));
    try {
      await act(async()=>{root.render(React.createElement(App));});
      await act(async()=>{await new Promise(r=>setTimeout(r,50));});

      // Open the first real day cell -> mounts DayEditor.
      const cell=document.querySelector('.cell.period:not(.blank):not(.future)');
      act(()=>{cell.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
      await act(async()=>{await new Promise(r=>setTimeout(r,10));});

      // Reveal the notes field if it's behind a disclosure toggle, then type into it.
      let notesField=document.querySelector('textarea[aria-label="یادداشت روز"]');
      if(!notesField){
        const toggle=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('افزودن یادداشت'));
        if(toggle){ act(()=>{toggle.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));}); await act(async()=>{await new Promise(r=>setTimeout(r,10));}); }
        notesField=document.querySelector('textarea[aria-label="یادداشت روز"]');
      }
      if(!notesField) throw new Error('notes textarea not found');

      const nativeSetter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set;
      act(()=>{
        nativeSetter.call(notesField,'یادداشت مهم امروز');
        notesField.dispatchEvent(new window.Event('input',{bubbles:true}));
      });

      // Immediately switch tabs (well under the 600ms debounce) -> unmounts DayEditor mid-timer.
      const insightsTab=[...document.querySelectorAll('button')].find(b=>(b.textContent||'').includes('تحلیل'));
      act(()=>{insightsTab.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));});
      await act(async()=>{await new Promise(r=>setTimeout(r,10));});

      // Give any (correctly) flushed save time to land in the store, but stay under 600ms so an
      // UNFLUSHED (buggy) debounce timer could not have fired on its own and rescued the note.
      await act(async()=>{await new Promise(r=>setTimeout(r,150));});

      const saved=await store.get();
      const firstIso='2026-08-05';
      globalThis.__uiTestResult={note:(saved.days[firstIso]||{}).notes||null};
    } finally {
      await act(async()=>{root.unmount();});
    }
  `;
  const out = await esbuild.build({ stdin: { contents: entry, resolveDir: process.cwd() + '/test', loader: 'jsx' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', loader: { '.jsx': 'jsx', '.png': 'dataurl', '.webp': 'dataurl' } });
  delete globalThis.__uiTestResult;
  await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
  const result = globalThis.__uiTestResult;
  assert.equal(result.note, 'یادداشت مهم امروز', 'note typed just before an unmount must survive, not be silently discarded');
});
