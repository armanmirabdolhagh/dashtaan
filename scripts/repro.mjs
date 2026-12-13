// Headless click-harness for "app blanks when I click X" bugs (catches runtime
// ReferenceErrors that npm run build can't — e.g. a symbol used but not imported).
// Usage: node scripts/repro.mjs "بیشتر"   (button text to click; repeatable args)
// Renders the full <App/> in jsdom on the in-memory store, clicks each arg in order,
// and reports if the root blanks. esbuild bundles on the fly (no build step).
import { JSDOM } from 'jsdom';
import esbuild from 'esbuild';
const dom = new JSDOM('<!doctype html><body><div id="root"></div>', { url:'http://localhost/', pretendToBeVisual:true });
global.window=dom.window; global.document=dom.window.document; global.HTMLElement=dom.window.HTMLElement;
global.requestAnimationFrame=cb=>setTimeout(cb,0);
Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});

const clicks = process.argv.slice(2);
const entry = `
import React,{act} from 'react'; import {createRoot} from 'react-dom/client';
import App from './src/App.jsx'; import {store} from './src/storage.js';
global.IS_REACT_ACT_ENVIRONMENT=true;
const days={}; for(let c=0;c<3;c++)for(let i=0;i<5;i++){const m=4+c;days['2026-0'+m+'-0'+(i+1)]={flow:'medium',symptoms:[],_m:1};}
await store.set({days,onboarded:true,theme:'dark',calSystem:'jalali',notifSettings:{},trackingGoal:'track',cycleStage:null,lock:null,deleted:{},lastExport:0,doctorVisits:[],reportInclude:{}});
const root=createRoot(document.getElementById('root'));
await act(async()=>{root.render(React.createElement(App));});
await act(async()=>{await new Promise(r=>setTimeout(r,50));});
const html=()=>document.getElementById('root').innerHTML;
const clicks=${JSON.stringify(clicks)};
for(const t of clicks){ const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes(t));
  if(!b){console.log('no button:',t);continue;}
  try{ act(()=>{b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));}); console.log('OK click:',t,'len',html().length); }
  catch(e){ console.log('CRASH ['+t+']:',e.message.split('\\n')[0]); process.exit(1); } }
if(html().length<200){console.log('!!! APP BLANKED');process.exit(1);}
console.log('PASS — no blank');
process.exit(0); // the mounted app's intervals keep the event loop alive; without this it never exits
`;
const out = await esbuild.build({ stdin:{contents:entry,resolveDir:process.cwd(),loader:'jsx'}, bundle:true, write:false, format:'esm', platform:'node', jsx:'automatic', loader:{ '.png':'dataurl', '.webp':'dataurl' } });
await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text).toString('base64'));
