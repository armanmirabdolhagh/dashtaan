// Wiki — «دانستنی‌ها», the website's encyclopedia rendered natively in the app (added 2026-08-30).
//
// CONTENT COMES FROM THE WEBSITE, ARCHITECTURE COMES FROM THE APP. website/{fa,ar}/wiki-*.html is
// the source of truth; scripts/extract-wiki.cjs turns it into structured data (src/wiki/wiki.*.js),
// and this file renders that data with the app's own components. Nothing here is raw HTML, so
// nothing reaches dangerouslySetInnerHTML — AGENTS.md's standing rule for PHASE_EXPLANATIONS
// applies to any prose the app renders, and this is by far the largest body of it.
//
// LOADED ON DEMAND, PER LOCALE. ~300 kB (Persian) / ~250 kB (Arabic) of article data sits behind a
// dynamic import() reached only when this tab is opened, and is deliberately excluded from the
// service worker's precache (see vite.config.js). A user who never enables the tab — it is OFF by
// default — never downloads a byte of it, and nobody downloads a locale they are not reading.
//
// ---- DESIGN, second pass (2026-08-30) -------------------------------------------------------
// The first version was an accordion inside an accordion: 35 article cards in three groups, each
// opening onto a list of collapsed questions. Reading one answer took THREE taps, the lead text
// appeared twice, and there was no way to find anything in a 35-article library except scrolling.
// Rebuilt around how a reference is actually used:
//
//   1. SEARCH FIRST. In a library this size the fastest path is typing two words, not scrolling
//      three groups. It matches titles, leads AND question text, because a reader usually
//      remembers the question ("why does it hurt") rather than the article name.
//   2. ONE TAP TO READ. Opening an article shows its answers ALREADY EXPANDED. The second
//      accordion is gone: nothing is hidden behind a chevron that the reader has already asked
//      for by opening the article.
//   3. LIST, NOT CARDS. Collapsed articles are compact rows — a title and a one-line lead — so a
//      whole group fits on a phone screen instead of three cards.
//
// STILL NO ROUTING, deliberately. Articles expand in place rather than opening a sub-page. A
// full-screen article view would need its own history entry to keep the Android back button
// working (the playbook's History-API rule), and a second popstate participant next to App.jsx's
// is a bug class this feature does not need to take on.
//
// 2026-11-01: the WHOLE wiki can now open as a sub-page (WikiPage.jsx) from in-app links. That page
// takes App.jsx's existing openSubPage-style history entry and its one popstate handler, so there is
// still no second popstate participant; inside it, articles still expand in place.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n.js';
import { toLocaleDigits } from '../format.js';
import { getLocale, baseLanguage } from '../locale-core.js';
import { IcoChevronDown, IcoClock, IcoSearch } from '../icons.jsx';
import { WIKI_GROUPS } from '../wiki/wiki.groups.js';
import { estimateReadMinutes } from '../wiki/wikiMeta.js';
import { getWikiIllustration } from '../wiki/wikiIllustrations.jsx';
import { buildSearchIndex, searchWiki } from '../wiki/wikiSearch.js';
import { WIKI_SYNONYMS as FA_SYNONYMS } from '../wiki/wiki.synonyms.fa.js';
import { articlesForReader } from '../wiki/wikiAudience.js';
import { scrollIntoViewSafe } from '../lib.js';
import { ExperimentalBadge } from '../ExperimentalBadge.jsx';
import { showsTranslationBadge } from '../translationReview.js';
import { isolateLatinDeep } from '../bidi.js';

// Synonym groups exist for Persian only: that is where the real-question evidence came from.
const SYNONYMS_BY_LANG = { fa: FA_SYNONYMS };

// One extracted paragraph: an array of lines, each an array of formatted runs.
function Block({ block }) {
  return (
    <p className="wiki-p">
      {block.lines.map((line, li) => (
        <React.Fragment key={li}>
          {li > 0 && <br />}
          {line.map((run, ri) => {
            // In-prose links stay links; citations live in `sources` and render as a footnote.
            if (run.href) return <a key={ri} href={run.href} target="_blank" rel="noopener noreferrer">{run.t}</a>;
            if (run.b) return <b key={ri}>{run.t}</b>;
            if (run.i) return <i key={ri}>{run.t}</i>;
            return <React.Fragment key={ri}>{run.t}</React.Fragment>;
          })}
        </React.Fragment>
      ))}
    </p>
  );
}

// A question and its answer, always expanded — see design note 2. The question is a heading rather
// than a button precisely because there is nothing left to toggle.
function Faq({ item, articleId, itemIndex, lang, isDecoy }) {
  // THE ILLUSTRATION LAYER IS OFF UNDER DECOY (2026-09-12). The wiki's drawings include labia
  // variants, full clitoral anatomy, the hymenal ring and cervical-mucus texture — on a screen
  // someone else may be holding, a labelled anatomical diagram is the loudest tell this app can
  // produce, louder than any sentence next to it. This is the same call decision D2 already made
  // five days earlier when it shipped the PBAC staining anchors as TEXT rather than diagrams:
  // "soaked-pad diagrams are a far louder tell than a number under this threat model."
  //
  // The ARTICLES stay — a period tracker containing a health encyclopedia is not itself a tell,
  // and blanking the tab would be one (the same "a blank-looking app is itself a tell" rule that
  // keeps period data visible in displayDays). Only the pictures go.
  //
  // Gated HERE, at the single call site of getWikiIllustration, rather than per-article: a future
  // illustration cannot forget to be decoy-aware, because there is nowhere else to add one.
  const Illustration = isDecoy ? null : getWikiIllustration(articleId, itemIndex, lang);
  return (
    <div className="wiki-faq">
      <h3 className="wiki-faq-q">{item.q}</h3>
      {Illustration && <Illustration />}
      {item.a.map((block, i) => <Block key={i} block={block} />)}
      {item.sources.length > 0 && (
        // Citations are a footnote, not body text: smaller, dimmer, and clearly separated. The
        // first version ran them inline at body size, where a row of underlined links competed
        // with the answer it was supporting.
        <p className="wiki-sources">
          <span className="wiki-sources-label">{t('wiki.article.sourcesLabel')}</span>
          {item.sources.map((s, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <a href={s.href} target="_blank" rel="noopener noreferrer">{s.t}</a>
            </React.Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

function ArticleRow({ article: raw, open, onToggle, lang, isDecoy, personal }) {
  // Drawn text with its Latin runs isolated in RTL (bidi.js); `raw` stays the data (ids, word count).
  const article = useMemo(() => isolateLatinDeep(raw, lang), [raw, lang]);
  return (
    <div className={'wiki-row' + (open ? ' open' : '')} id={'wiki-article-' + article.id}>
      <button type="button" className="wiki-row-head" onClick={onToggle} aria-expanded={open}>
        <span className="wiki-row-text">
          <span className="wiki-row-title">{article.title}</span>
          {!open && article.lead && <span className="wiki-row-lead">{article.lead}</span>}
          {/* Item count is real data (article.items.length); read time is a stated ESTIMATE from
              word count (see wikiMeta.js's own comment on WORDS_PER_MINUTE), not a measured
              figure — same "derived, not fabricated" discipline Screening's meta badges hold to. */}
          <span className="wiki-row-meta">
            <span className="wiki-row-badge">{t('wiki.article.itemCount', { count: article.items.length })}</span>
            <span className="wiki-row-badge badge-time"><IcoClock size={12} aria-hidden="true"/>{t('wiki.article.readTime', { minutes: estimateReadMinutes(raw) })}</span>
          </span>
        </span>
        <IcoChevronDown size={18} aria-hidden="true" className="wiki-row-chev" />
      </button>
      {open && (
        <div className="wiki-row-body">
          {/* Urdu and Pashto articles are unreviewed translations: «آزمایشی» at the top until the
              article id is on UR_PS_REVIEWED_ARTICLES (translationReview.js). `lang` is this tab's
              loaded locale, so the badge follows the text actually on screen. */}
          {showsTranslationBadge(article.id, lang) && <ExperimentalBadge/>}
          {article.lead && <p className="wiki-lead">{article.lead}</p>}
          {/* "For you" (2026-11-01, plan step 7): computed from her own logs, marked «آزمایشی».
              Only ever passed outside decoy — see PersonalAnswers.jsx. */}
          {personal}
          {article.items.map((item, i) => <Faq key={i} item={item} articleId={article.id} itemIndex={i} lang={lang} isDecoy={isDecoy} />)}
          {/* Article-level references: the citations from the website original whose question was
              reworded in the current translation, so they could not be tied to one answer without
              risking attaching a source to a claim it does not support. Shown as further reading
              rather than dropped — see scripts/extract-wiki.cjs. */}
          {article.sources && article.sources.length > 0 && (
            <p className="wiki-sources wiki-sources-article">
              <span className="wiki-sources-label">{t('wiki.article.furtherReadingLabel')}</span>
              {article.sources.map((s, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <span aria-hidden="true"> · </span>}
                  <a href={s.href} target="_blank" rel="noopener noreferrer">{s.t}</a>
                </React.Fragment>
              ))}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// `isDecoy` is a plain prop rather than a display-state transform, the same shape DoctorPage,
// TestsPage and MrsSettings already use: there is no user DATA here to strip, only a rendering
// decision, so there is nothing for an applyDecoyStrip-style helper to hold.
// Since 2026-11-03 it renders ONLY inside WikiPage (the sub-page the in-context links and the Insights
// search box open; the wiki tab was removed), so the page heading lives in WikiPage's header.
// `initialArticleId` opens and scrolls to one article, `autoFocusSearch` puts the caret in the box,
// and `personal` maps article ids to "for you" blocks. `lifeStage` hides the adult articles from an
// adolescent (wikiAudience.js).
function Wiki({ isDecoy, lifeStage = null, personal = null, initialArticleId = null, autoFocusSearch = false }) {
  const [allArticles, setArticles] = useState(null);   // null = still loading
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState(initialArticleId);
  const [query, setQuery] = useState('');
  // WIKI_GROUPS has no synthetic "all" id of its own, so the filter state is either that literal
  // string or the group's own first-id key (group.ids[0], the same key `renderRows`'/the group
  // loop's own `key=` prop already uses below) — no new id scheme invented for this.
  const [filterGroup, setFilterGroup] = useState('all');
  const lang = baseLanguage(getLocale());
  const bodyRef = useRef(null);

  useEffect(() => {
    let alive = true;
    const load = lang === 'ar'
      ? import('../wiki/wiki.ar.js')
      : lang === 'ur'
        ? import('../wiki/wiki.ur.js')
        : lang === 'ps'
          ? import('../wiki/wiki.ps.js')
          : lang === 'en'
            ? import('../wiki/wiki.en.js')
            : lang === 'es'
              ? import('../wiki/wiki.es.js')
              : lang === 'fr'
                ? import('../wiki/wiki.fr.js')
                : lang === 'hy'
                  ? import('../wiki/wiki.hy.js')
                  : import('../wiki/wiki.fa.js');
    load.then(m => { if (alive) setArticles(m.WIKI_ARTICLES); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [lang]);

  // What this reader may see, before anything else reads the list: search, groups and counts all
  // work on the same filtered set, so a hidden article cannot surface through any of them.
  const articles = useMemo(() => (allArticles ? articlesForReader(allArticles, lifeStage) : null), [allArticles, lifeStage]);

  // The article a link opened: scroll it into view once the data has arrived.
  useEffect(() => {
    if (!articles || !initialArticleId) return;
    scrollIntoViewSafe(document.getElementById('wiki-article-' + initialArticleId));
  }, [articles, initialArticleId]);

  // Search reads whole articles word by word, with the words people actually type mapped to the
  // words the articles use. Why, and how it ranks: src/wiki/wikiSearch.js.
  const searchIndex = useMemo(() => (articles ? buildSearchIndex(articles) : null), [articles]);
  const results = useMemo(() => {
    if (!searchIndex) return null;
    return searchWiki(searchIndex, query, SYNONYMS_BY_LANG[lang] || []);
  }, [searchIndex, query, lang]);

  if (failed) return <div className="tab-content"><p className="note">{t('wiki.page.loadError')}</p></div>;
  if (!articles) return <div className="tab-content"><p className="note">{t('wiki.page.loading')}</p></div>;

  const byId = Object.fromEntries(articles.map(a => [a.id, a]));
  const toggle = id => setOpenId(cur => (cur === id ? null : id));

  const renderRows = list => list.map(a => (
    <ArticleRow key={a.id} article={a} open={openId === a.id} onToggle={() => toggle(a.id)} lang={lang} isDecoy={isDecoy}
      personal={personal ? personal[a.id] || null : null} />
  ));

  return (
    <div className="tab-content" ref={bodyRef}>
      <div className="wiki-search">
        <IcoSearch size={17} aria-hidden="true" className="wiki-search-icon" />
        <input type="search" className="wiki-search-input" value={query} autoFocus={autoFocusSearch}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('wiki.search.placeholder')} aria-label={t('wiki.search.placeholder')} />
      </div>

      {/* Filter chips are hidden while actively searching, not merely inert — a visible "all/
          for-women/…" strip sitting above search results that ignores taps would read as broken,
          not as "search overrides the filter". Same "one active filtering mechanism at a time"
          call Screening's own filter strip never had to make, since it has no search box. */}
      {!results && (
        <div className="wiki-filter-strip" role="tablist" aria-label={t('wiki.filter.all', { count: articles.length })}>
          <button type="button" role="tab" aria-selected={filterGroup === 'all'}
            className={'wiki-filter-chip' + (filterGroup === 'all' ? ' active' : '')}
            onClick={() => setFilterGroup('all')}>
            {t('wiki.filter.all', { count: articles.length })}
          </button>
          {WIKI_GROUPS.map(group => {
            const count = group.ids.filter(id => byId[id]).length;
            if (!count) return null;
            const gid = group.ids[0];
            return (
              <button type="button" role="tab" aria-selected={filterGroup === gid} key={gid}
                className={'wiki-filter-chip' + (filterGroup === gid ? ' active' : '')}
                onClick={() => setFilterGroup(gid)}>
                {group.title[lang] || group.title.fa} ({toLocaleDigits(count)})
              </button>
            );
          })}
        </div>
      )}

      {results ? (
        results.length ? (
          <div className="wiki-group">
            <div className="wiki-group-title" role="heading" aria-level="2">
              {t('wiki.search.resultCount', { count: results.length })}
            </div>
            {renderRows(results)}
          </div>
        ) : (
          <p className="note" style={{ lineHeight: 1.9 }}>{t('wiki.search.empty')}</p>
        )
      ) : (
        WIKI_GROUPS.filter(group => filterGroup === 'all' || group.ids[0] === filterGroup).map(group => {
          const present = group.ids.map(id => byId[id]).filter(Boolean);
          if (!present.length) return null;
          return (
            <div className="wiki-group" key={group.ids[0]}>
              {/* Group headings are the website's own editorial copy, per locale — not t() keys, so
                  a heading renamed on the site reaches the app on the next extraction. */}
              <div className="wiki-group-title" role="heading" aria-level="2">{group.title[lang] || group.title.fa}</div>
              {renderRows(present)}
            </div>
          );
        })
      )}

      <p className="note" style={{ lineHeight: 1.9, marginTop: 'var(--md)' }}>{t('wiki.page.footer')}</p>
    </div>
  );
}

export { Wiki };
