import React, { useEffect, useReducer } from 'react';
import { ART_VIEWBOX, ART_WIDTH, ART_HEIGHT } from './character/artIndex.js';
import { loadArt, peekArt } from './character/artCache.js';

// One mascot drawing: even-odd paths whose colours come from index.css by role (.narengi-fill,
// -shade, -blush, -ink), so dark mode stays in one place. `art` is one module of src/character/art/; null
// draws nothing (the reserved box stays, so the headline never reflows). Shared by NarengiMascot.jsx
// and scripts/native-narengi.mjs, which renders it for the native apps.
export function CharacterPaths({ art }) {
  if (!art) return null;
  return <>
    <path className="narengi-fill" fillRule="evenodd" d={art.fill}/>
    {art.shade && <path className="narengi-shade" fillRule="evenodd" d={art.shade}/>}
    {art.blush && <path className="narengi-blush" fillRule="evenodd" d={art.blush}/>}
    <path className="narengi-ink" fillRule="evenodd" d={art.ink}/>
  </>;
}

// The mascot as a still picture, outside the Calendar header: one look, no state, no taps, no
// motion. It never depends on her data, so it can appear anywhere decorative (an empty screen),
// and never next to clinical or safety content. Decorative: aria-hidden, no text.
export function StillCharacter({ look, className = '' }) {
  const [, redraw] = useReducer(n => n + 1, 0);
  useEffect(() => {
    let live = true;
    loadArt(look).then(() => { if (live) redraw(); }, () => {}); // offline before it ever loaded: an empty box
    return () => { live = false; };
  }, [look]);
  return (
    <svg className={`narengi narengi-still ${className}`.trim()} viewBox={ART_VIEWBOX} aria-hidden="true"
      focusable="false" style={{ aspectRatio: `${ART_WIDTH} / ${ART_HEIGHT}` }} data-look={look}>
      <CharacterPaths art={peekArt(look)}/>
    </svg>
  );
}
