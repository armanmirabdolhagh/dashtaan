// The wiki's illustrations for the native apps, drawn by the PWA's own components.
//   node scripts/native-wiki-illustrations.mjs          (needs Playwright's Chromium; see below)
// src/wiki/wikiIllustrations.jsx draws each illustration as SVG with labels in the reader's language
// and colours from the theme. Neither native vector format renders SVG text, so this renders every
// illustration in every label language and both themes in Chromium, with the app's own CSS and
// fonts, and saves each as a WebP:
//   android-native/app/src/main/assets/wiki/<name>-<lang>-<theme>.webp
//   ios-native/Dashtan/Resources/wiki/<name>-<lang>-<theme>.webp
// and writes which question each belongs to (getWikiIllustration's own map, probed over every
// article and question, not copied) to content/wikiIllustrations.json in both apps.
// The manifest is checked by `npm test` (it is cheap and needs no browser); the images are not, so
// re-run this whenever wikiIllustrations.jsx, the theme colours or the fonts change.
// Like the PWA, the native apps show no illustration under decoy: the gate is at the one call site.
import { writeFileSync } from 'node:fs';
import { LOCALES } from './native-i18n.mjs';
import { ROOT, THEMES, loadPwaSlice, openShooter } from './native-illustration-shots.mjs';

export const MANIFEST_PATHS = ['android-native/app/src/main/assets/content/wikiIllustrations.json',
  'ios-native/Dashtan/Resources/content/wikiIllustrations.json'];
const DIRS = ['android-native/app/src/main/assets/wiki', 'ios-native/Dashtan/Resources/wiki'];
/** The content width the wiki article body has on a phone (360–412 dp screens, less the gutters). */
const RENDER_WIDTH = 360;

async function loadPwa() {
  await loadPwaSlice(`
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { getWikiIllustration } from './src/wiki/wikiIllustrations.jsx';
    globalThis.__wi = { React, renderToStaticMarkup, getWikiIllustration };`);
  return globalThis.__wi;
}

/** CyclePhasesIllustration -> cycle_phases */
const slug = component => component.replace(/Illustration$/, '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();

/**
 * `questions`: articleId -> { questionIndex: name }, probed from getWikiIllustration over every article and
 * question. `captions`: name -> { lang: the spoken label } (the wrapper's aria-label, so a screen reader says
 * what the PWA's says).
 */
export async function buildManifest() {
  const { React, renderToStaticMarkup, getWikiIllustration } = await loadPwa();
  const { WIKI_ARTICLES } = await import('../src/wiki/wiki.fa.js');
  const questions = {};
  const captions = {};
  for (const a of WIKI_ARTICLES) {
    a.items.forEach((_, i) => {
      const draw = getWikiIllustration(a.id, i, 'fa');
      if (!draw) return;
      const name = slug(draw().type.name);
      (questions[a.id] ||= {})[i] = name;
      for (const lang of LOCALES) {
        const html = renderToStaticMarkup(React.createElement(getWikiIllustration(a.id, i, lang)));
        const label = /aria-label="([^"]*)"/.exec(html)?.[1] ?? '';
        (captions[name] ||= {})[lang] = label.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
      }
    });
  }
  return JSON.stringify({ questions, captions }) + '\n';
}

async function render() {
  const P = await loadPwa();
  const manifest = JSON.parse(await buildManifest());
  const names = [...new Set(Object.values(manifest.questions).flatMap(Object.values))].sort();
  const sample = Object.entries(manifest.questions).flatMap(([id, byIndex]) => Object.entries(byIndex).map(([i, name]) => ({ id, i: +i, name })));
  const shooter = await openShooter(RENDER_WIDTH, 'dashtan-wiki-illustrations');
  let written = 0;
  for (const theme of THEMES) for (const lang of LOCALES) {
    const blocks = names.map(name => {
      const { id, i } = sample.find(s => s.name === name);
      return `<div class="shot" data-name="${name}">${P.renderToStaticMarkup(P.getWikiIllustration(id, i, lang)())}</div>`;
    }).join('');
    await shooter.load({ lang, theme, body: blocks,
      style: `.shot{width:${RENDER_WIDTH}px;margin-bottom:24px} .shot .wiki-illustration-wrap{margin:0}` });
    for (const name of names) {
      await shooter.save(`.shot[data-name="${name}"] .wiki-illustration-wrap`, DIRS, `${name}-${lang}-${theme}`);
      written++;
    }
  }
  await shooter.close();
  for (const p of MANIFEST_PATHS) writeFileSync(ROOT + p, JSON.stringify(manifest) + '\n');
  console.log(`wrote ${written} illustrations and the manifest`);
}

if (import.meta.url === `file://${process.argv[1]}`) await render();
