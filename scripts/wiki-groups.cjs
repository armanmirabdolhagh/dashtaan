// Group headings for src/wiki/wiki.groups.js, merged by scripts/extract-wiki.cjs (2026-11-01).
//
// WHY THIS EXISTS. The extractor used to rebuild every heading from the website alone: fa from
// website/fa/wiki.html, ar from website/ar/wiki.html BY POSITION, nothing else. Two silent failures
// followed. (1) The en/es/fr/ur/ps headings, which live only in wiki.groups.js, were deleted on every
// run, and the app showed Persian headings in those locales without any test failing until the
// all-locales heading check ran. (2) A new section in the fa index shifted every later ar heading
// onto the wrong group. Both were hit on 2026-10-31 and fixed by hand.
//
// THE RULE NOW. A group is identified by its ARTICLES, not its position or first id: each fa group
// is matched to the previous group, and to the ar index section, that shares the most article ids
// with it. Then:
//   fa  <- the fa index heading (the site stays the source of truth for Persian)
//   ar  <- the matching ar index section's heading, else the previous ar heading
//   any other locale <- the previous heading, untouched
// A group with no heading for some locale is an ERROR naming the group and the locales, never a
// silent Persian fallback: the fix is to add the heading to wiki.groups.js by hand, which this
// module then preserves on every later run.
//
// Pure: no fs, so test/wiki-groups-merge.test.js can drive it without reading website/.

const LOCALES = ['fa', 'ar', 'ur', 'ps', 'en', 'es', 'fr', 'hy'];

function bestMatch(ids, candidates) {
  const want = new Set(ids);
  let best = null;
  let bestShared = 0;
  for (const c of candidates) {
    const shared = c.ids.filter(id => want.has(id)).length;
    if (shared > bestShared) { best = c; bestShared = shared; }
  }
  return best;
}

/**
 * @param {{ids:string[], title:string}[]} faGroups  sections of website/fa/wiki.html, in order
 * @param {{ids:string[], title:string}[]} arGroups  sections of website/ar/wiki.html
 * @param {{ids:string[], title:Object}[]} previous  the current WIKI_GROUPS ([] if none)
 * @returns {{ids:string[], title:Object}[]}
 */
function mergeGroupTitles(faGroups, arGroups, previous) {
  const missing = [];
  const groups = faGroups.map(g => {
    const prev = bestMatch(g.ids, previous);
    const ar = bestMatch(g.ids, arGroups);
    const title = {};
    for (const loc of LOCALES) {
      const value = loc === 'fa' ? g.title
        : loc === 'ar' ? ((ar && ar.title) || (prev && prev.title.ar))
        : (prev && prev.title[loc]);
      if (value) title[loc] = value;
    }
    const lacking = LOCALES.filter(loc => !title[loc]);
    if (lacking.length) missing.push(`"${g.title}" (first article ${g.ids[0]}): no heading for ${lacking.join(', ')}`);
    return { ids: g.ids, title };
  });
  if (missing.length) {
    throw new Error('wiki group headings missing — add them to src/wiki/wiki.groups.js by hand, then re-run:\n  '
      + missing.join('\n  '));
  }
  return groups;
}

module.exports = { mergeGroupTitles, LOCALES };
