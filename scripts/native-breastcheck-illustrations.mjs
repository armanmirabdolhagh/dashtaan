// The breast self-check guide's three illustrations for the native apps, drawn by the PWA's own
// components (src/breastCheck/illustrations.jsx).
//   node scripts/native-breastcheck-illustrations.mjs          (needs Playwright's Chromium)
// The drawings are SVG with labels in the reader's language (BREAST_GUIDE.labels) and theme colours,
// and the poses and pressures run in her reading direction; neither native vector format renders SVG
// text. So each is rendered in every locale and both themes, with the app's CSS and fonts, and only
// the <svg> is saved, on the figure box's own --surface-2, as WebP:
//   android-native/app/src/main/assets/breastcheck/<name>-<lang>-<theme>.webp
//   ios-native/Dashtan/Resources/breastcheck/<name>-<lang>-<theme>.webp
// The figure box and its caption (BREAST_GUIDE.figures, already in assets/content/breastGuide.<l>.json)
// are drawn natively. `npm test` checks every file is present; re-run this whenever illustrations.jsx,
// a guide's labels, the theme colours or the fonts change. Like the PWA, the native page shows none
// of them under decoy.
import { LOCALES } from './native-i18n.mjs';
import { THEMES, loadPwaSlice, openShooter } from './native-illustration-shots.mjs';

export const NAMES = ['poses', 'coverage', 'pressure'];
export const DIRS = ['android-native/app/src/main/assets/breastcheck', 'ios-native/Dashtan/Resources/breastcheck'];
/** The svg's own viewBox width: at 411dp it fills the step card (gutters, card and figure padding off) at ~313dp. */
const RENDER_WIDTH = 320;

async function render() {
  await loadPwaSlice(`
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';
    import { setLocale } from './src/locale-core.js';
    import { MirrorPosesIllustration, CoverageIllustration, PressureIllustration } from './src/breastCheck/illustrations.jsx';
    ${LOCALES.map(l => `import { BREAST_GUIDE as G_${l} } from './src/breastCheck/breastGuide.${l}.js';`).join('\n    ')}
    globalThis.__bc = { React, renderToStaticMarkup, setLocale,
      draw: { poses: MirrorPosesIllustration, coverage: CoverageIllustration, pressure: PressureIllustration },
      guides: { ${LOCALES.map(l => `${l}: G_${l}`).join(', ')} } };`);
  const P = globalThis.__bc;
  const shooter = await openShooter(RENDER_WIDTH, 'dashtan-breastcheck-illustrations');
  let written = 0;
  for (const theme of THEMES) for (const lang of LOCALES) {
    P.setLocale(lang); // inReadingOrder() reads the locale's direction
    const { labels, figures } = P.guides[lang];
    const body = NAMES.map(name =>
      `<div class="shot" data-name="${name}">${P.renderToStaticMarkup(P.React.createElement(P.draw[name], { labels, caption: figures[name] }))}</div>`).join('');
    await shooter.load({ lang, theme, body, style: `.shot{width:${RENDER_WIDTH}px;margin-bottom:24px;background:var(--surface-2)} .shot .bc-illustration{margin:0;padding:0;background:none}` });
    for (const name of NAMES) {
      await shooter.save(`.shot[data-name="${name}"] svg`, DIRS, `${name}-${lang}-${theme}`);
      written++;
    }
  }
  await shooter.close();
  console.log(`wrote ${written} breast-check illustrations`);
}

if (import.meta.url === `file://${process.argv[1]}`) await render();
