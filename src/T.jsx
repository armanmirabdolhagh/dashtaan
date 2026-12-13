// <T> — renders a message that has a JSX ELEMENT inside the sentence.
//
// This is the only React-aware part of the message layer, and it is this small on purpose: all
// the work is `tParts()` in i18n.js, which is pure so that sw.js and
// notifications.js can use the same bundle. See i18n.js's header for why the split exists.
//
// Use `t()` for plain text. Reach for <T> only when an element genuinely belongs mid-sentence —
// 109 lines in this app currently embed a `<b className="num">` inside Persian prose, and those
// are exactly the ones a translator cannot reorder while they are written as JSX adjacency.
//
//   <T id="insights.trend.lengthening"
//      values={{ from: <b className="num">{toLocaleDigits(x)}</b>,
//                to:   <b className="num">{toLocaleDigits(y)}</b> }} />
//
// Note the explicit toLocaleDigits inside the element: i18n.js localizes values passed as
// NUMBERS, and these are elements, so their contents are the caller's responsibility.
//
// Keys: parts are positional and the array is stable for a given template, so the index is a
// legitimate key here — there is no reordering or insertion within one render.

import React from 'react';
import { tParts } from './i18n.js';

export function T({ id, values }) {
  return <>{tParts(id, values).map((part, i) => <React.Fragment key={i}>{part}</React.Fragment>)}</>;
}
