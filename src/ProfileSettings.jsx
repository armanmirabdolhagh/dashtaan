// «پروفایل من» — the profile editor (PROFILE_ONBOARDING_SPEC.md §9).
//
// One page holding every onboarding answer as an editable row, absorbing controls that were
// scattered across four places. §1's second problem was that real features are unfindable: MRS sat
// behind a Settings toggle a perimenopausal user only found if she already knew to look,
// contraception lived inside DayEditor's clinical tab (it is on the sex tab as of 2026-08-16),
// DRSP was a collapsed row in a settings card,
// and pregnancy/postpartum was behind a chevron. They are all here now, next to the answer that
// makes each one relevant.
//
// DEMOTE, DON'T HIDE (§9). Two consequences visible in this file:
//   - Nothing is REMOVED from where it used to live. Contraception renders here AND in DayEditor
//     via the shared ContraceptionControl — see that component's own comment for why moving it
//     outright would have been the same mistake this rule forbids. (Its tab within DayEditor DID
//     move, clinical -> sex, on 2026-08-16; that is a relocation inside one surface, not a removal
//     of the surface, and this page is the reason it can be relocated safely at all.)
//   - Rows appear based on the profile but the profile itself is always fully editable, so a user
//     whose situation changed before she updated her answers is never in a dead end.
//
// Follows the .notif-page pattern (SymptomSettings.jsx is the minimal reference): focus trap,
// header X then title, .notif-row/.notif-info/.notif-label/.notif-desc/.toggle, trailing spacer.
//
// ALL PERSIAN COPY HERE IS NOT-YET-NATIVE-SPEAKER-REVIEWED except the FAM warning, which is reused
// verbatim — see ../AGENTS.md's clinical-copy list.
import React from 'react';
import { fmtDate, todayISO } from './format.js';
import { DisclosureRow, PageLinkRow } from './settingsRows.jsx';
import { SymptomSettings } from './SymptomSettings.jsx';
import { PostpartumSettings } from './PostpartumSettings.jsx';
// SelectableCard is the SAME control the onboarding screen uses for this exact question — shared
// from components.jsx rather than reimplemented, because «مرحلهٔ زندگی» is asked in two places and
// must not look or behave like two different things.
import { ContraceptionControl, SelectableCard } from './components.jsx';
import { scrollIntoViewSafe, useFocusTrap } from './lib.js';
// INTENT_OPTIONS is shared with onboarding on purpose — this page asks the identical question,
// and it briefly carried its own shortened labels that lost the distinctions the real ones make.
import { INTENT_OPTIONS, LIFE_STAGE_OPTIONS, intentWantsDrsp, toggleIntent } from './profileControls.js';
import { t } from './i18n.js';
import { askConfirm } from './ConfirmDialog.jsx';

// Every write here goes through {...PROFILE_DEFAULTS, ...p, ...patch} so a profile that predates a
// field (or is null entirely, for anyone who onboarded before this shipped) still saves a complete
// object. Named rather than inlined at both call sites: spreading defaults and then re-specifying
// one of the same keys in the same literal is a duplicate-key warning and reads as a mistake even
// where the override is intended.
const PROFILE_DEFAULTS = {
  lifeStage: 'undisclosed', menarcheApprox: null, intents: [], effort: 'minimal',
  version: 1, completedAt: null, drspPromptSince: null,
};

// Field — a label, its description, and the control it labels, as ONE unit with a single divider
// underneath the whole thing.
//
// Why this exists (2026-08-16): the stacked-control sections were built as a bordered `.notif-row`
// for the label followed by a separate borderless row for the control, which put a hairline
// BETWEEN a heading and the thing it describes. Visually that groups each control with the section
// BELOW it — «چی برات مهمه؟» sat above a line and its chips below it, reading as if the chips
// belonged to «هدف ردیابی». Row stays for the label-and-trailing-control shape (a toggle or button
// on the same line); Field is for label-above-control.
function Field({ label, desc, children, last, className }) {
  return (
    <div className={className} style={{ padding: '14px 0', borderBottom: last ? 0 : '1px solid var(--line)' }}>
      <div className="notif-label">{label}</div>
      {desc && <div className="notif-desc" style={{ marginBottom: 10 }}>{desc}</div>}
      {children}
    </div>
  );
}

function Row({ label, desc, children, last }) {
  return (
    <div className="notif-row" style={last ? { border: 0 } : undefined}>
      <div className="notif-info">
        <div className="notif-label">{label}</div>
        {desc && <div className="notif-desc">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function ProfileSettings({
  profile, mrsAssessments, saveAll, a, calSystem, ping,
  trackingGoal, perimenopauseFlag, drspEnabled, postpartumSince, postpartumBreastfeeding, pregnantSince,
  onPostpartumClear, onPregnancyEnd, pregnancyEndPatch, onSetGoal, enabledSymptoms,
  contraception, onContraceptionSet, onContraceptionStop, onMissedDoseToggle, onOpenWikiArticle,
  contraceptionHistory, onContraceptionSinceChange,
  onOpenMrsSettings, targetRow, onTargetRowOpened, childOpen, onClose,
}) {
  const trap = useFocusTrap(true, onClose);
  // «بارداری و پس از زایمان» is controlled here, not by the row alone: setLifeStage opens it when
  // she picks postpartum without a delivery date (see there).
  // `targetRow === 'postpartum'` arrives from the feed's «openPregnancySettings» action.
  const [postpartumOpen, setPostpartumOpen] = React.useState(targetRow === 'postpartum');
  const openPostpartum = () => {
    setPostpartumOpen(true);
    // After the render that mounts the panel, bring it into view if it is off-screen.
    setTimeout(() => scrollIntoViewSafe(document.getElementById('settings-postpartum-panel'), { nudge: true }), 0);
  };
  React.useEffect(() => {
    if (!targetRow) return;
    if (targetRow === 'postpartum') openPostpartum();
    if (onTargetRowOpened) onTargetRowOpened();
  }, [targetRow, onTargetRowOpened]); // same consume-once shape as DataTab's targetRow
  // `profile` is null for anyone who onboarded before this shipped, or who is mid-migration. Every
  // read below tolerates that rather than the page refusing to render — an empty profile editor she
  // can fill in is strictly better than a blank screen or a crash.
  const p = profile || {};
  const intents = Array.isArray(p.intents) ? p.intents : [];
  const lifeStage = p.lifeStage || 'undisclosed';

  // Writing the profile ALWAYS goes through here, so profile.lifeStage cannot drift from the
  // top-level fields it mirrors. The existing fields stay authoritative (§13) — this keeps the
  // mirror honest, it does not make the profile the source of truth.
  //
  // `topLevel` carries the mirrored fields in the SAME saveAll patch, never in a follow-up call:
  // two saveAll()s in a row would leave a window where the profile says «باردارم» and
  // pregnantSince is still null, which is exactly the kind of inconsistent intermediate state the
  // engine's prediction-suspension logic would read. It is a second parameter rather than two
  // separate writers because both callers below need it and a "usually one but sometimes two"
  // helper is how the pair drifts apart.
  const writeProfile = (patch, topLevel) => saveAll({
    profile: {
      ...PROFILE_DEFAULTS, ...p, ...patch, lastReviewedAt: todayISO(),
    },
    ...topLevel,
  });

  // Ticking «علائم قبل از پریود اذیتم می‌کنه» (or «الگو داشتن علائم») auto-starts DRSP for two
  // cycles, exactly as onboarding does — the same answer must not mean two different things
  // depending on which screen she gave it on. See DRSP_AUTO_INTENTS in profileControls.js.
  //
  // Three properties this has to hold, and each has a test:
  //   - It only ever turns DRSP **on**. Unticking the intent must not revoke a form she has been
  //     filling in for weeks.
  //   - If she has already turned DRSP off by hand, ticking the intent again re-arms it — that is
  //     an explicit action on her part, not a background re-enable. Nothing here fires on render.
  //   - `drspPromptSince` is stamped only when the auto-start actually fires, so someone who
  //     enabled DRSP herself from the row below keeps the prompt indefinitely.
  //   - It is gated on LIFE STAGE as well as intent (2026-09-06, index task 25). `intentWantsDrsp`
  //     takes an allowlist of adult stages and fails closed on anything else, so a girl at menarche
  //     — or anyone who picked «ترجیح می‌دم نگم» — never has daily hopelessness/guilt ratings
  //     switched on by ticking a symptoms chip. The gate lives inside the shared predicate rather
  //     than at each call site precisely so this second call site cannot forget it.
  const setIntents = next => {
    const autoStart = intentWantsDrsp(next, lifeStage) && !drspEnabled;
    writeProfile(
      { intents: next, ...(autoStart ? { drspPromptSince: todayISO() } : {}) },
      {
        ...(autoStart ? { drspEnabled: true } : {}),
      },
    );
    if (autoStart && ping) ping(t('profileSettings.intents.drspAutoStartPing'));
  };

  const setLifeStage = next => {
    writeProfile({ lifeStage: next }, {
      perimenopauseFlag: next === 'perimenopause',
      // Leaving a recorded pregnancy for anything but postpartum is a non-delivery end: archive
      // its dates through the shared writer (added 2026-09-24). Postpartum is excluded because a
      // delivery date is about to be entered, which clears pregnantSince itself.
      ...(pregnantSince && next !== 'pregnant' && next !== 'postpartum' && pregnancyEndPatch
        ? pregnancyEndPatch(false)
        : { pregnantSince: next === 'pregnant' ? todayISO() : null }),
      ...(next === 'postpartum' ? {} : { postpartumSince: null, postpartumBreastfeeding: false }),
      ...(next === 'menarche' ? { cycleStage: 'new' } : {}),
    });
    if (next === 'postpartum' && !postpartumSince) {
      // Postpartum needs a DELIVERY DATE, which the life-stage choice can't collect — open the row
      // that can rather than leaving a half-set state that suspends nothing.
      openPostpartum();
    }
  };

  // §11.5 — the FAM gate must survive into the profile editor, not just onboarding. The copy was a
  // hardcoded Persian literal until 2026-09-13, which meant a woman reading the app in any other
  // language got an unreadable native confirm() on the one screen that tells her Dashtan is NOT
  // contraception — a safety boundary, not a label. It now reads the same already-reviewed clinical
  // text every locale has as onboarding.preventGate.famWarning, plus its own closing question.
  // Two keys, not a concatenated sentence: the question moves position between languages.
  const setGoal = async g => {
    if (g === 'prevent' && trackingGoal !== 'prevent' && !(await askConfirm(`${t('onboarding.preventGate.famWarning')} ${t('profileSettings.goal.preventConfirmQuestion')}`, { confirmLabel: t('profileSettings.goal.prevent'), cancelLabel: t('lockSettings.panel.cancelButton') }))) return;
    if (onSetGoal) onSetGoal(g); else saveAll({ trackingGoal: g });
  };

  return (
    // notif-page-base: this page opens three other .notif-pages (pregnancy/postpartum, symptoms,
    // MRS) and must sit BENEATH them. Without it they all share z-index:60 and stacking falls
    // through to DOM order — where App.jsx mounts this one last, so everything it launched
    // rendered behind it. See the rule's own comment in index.css.
    //
    // childOpen drops aria-modal and hides this subtree from assistive tech while one of those
    // three is on top — the same defect in the a11y layer that the z-index was in the visual one:
    // two simultaneous aria-modal dialogs is not a state a screen reader can represent. The focus
    // trap is deliberately left ACTIVE: useFocusTrap restores focus to whatever was focused before
    // it mounted when `active` goes false, which would yank focus straight out of the child page
    // the moment it opened.
    <div className={'notif-page notif-page-base'} role="dialog" aria-modal={childOpen ? undefined : 'true'}
      aria-hidden={childOpen || undefined} aria-label={t('profileSettings.header.title')} ref={trap}>
      <header className="notif-page-head">
        <button type="button" className="iconbtn" aria-label={t('profileSettings.header.closeAriaLabel')} onClick={onClose}>
          <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>×</span>
        </button>
        <div className="notif-page-title">{t('profileSettings.header.title')}</div>
      </header>

      <div className="notif-desc notif-page-intro">
        {t('profileSettings.header.intro')}
      </div>

      {/* --- Card 1: life stage, and everything that depends on it --------------------------- */}
      <div className="card profile-card-lifestage">
        {/* Selectable rows, not a <select> (fixed 2026-08-16). A native picker opens an OS-drawn
            overlay this app cannot position or theme — on the reported device it painted a dark
            panel across the page header, which looks broken and is unreadable against the cream
            page. Rows also match how onboarding asks the identical question, so the two screens
            don't teach two different interactions for one answer. */}
        <Field label={t('profileSettings.lifeStage.label')} desc={t('profileSettings.lifeStage.desc')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* Same list, same order as onboarding — LIFE_STAGE_OPTIONS, not a local copy. The
                local copy is what put «هیچ‌کدوم از موارد بالا» second, above four of the options it
                claimed to be below. `sub` is deliberately not rendered here: six roomy cards with
                explanations is an onboarding screen, not a settings row. */}
            {LIFE_STAGE_OPTIONS.map(o => (
              <SelectableCard key={o.id} selected={lifeStage === o.id} title={t(o.labelKey)}
                onClick={() => { if (lifeStage !== o.id) setLifeStage(o.id); }}/>
            ))}
          </div>
        </Field>

        {lifeStage === 'menarche' && (
          <Row label={t('profileSettings.menarche.label')} desc={p.menarcheApprox
            ? t('profileSettings.menarche.recorded', { year: Number(String(p.menarcheApprox).slice(0, 4)) })
            : t('profileSettings.menarche.unrecorded')}/>
        )}

        {/* In place (2026-09-23): a date and two switches — short enough not to need a page. */}
        <DisclosureRow id="postpartum" className="settings-row-postpartum"
          label={t('profileSettings.postpartum.label')}
          desc={postpartumSince ? t('profileSettings.postpartum.deliveryDate', { date: fmtDate(postpartumSince, calSystem, { withYear: true }) })
            : pregnantSince ? t('profileSettings.postpartum.pregnantStatus')
            : t('profileSettings.postpartum.unrecorded')}
          open={postpartumOpen} onOpenChange={setPostpartumOpen}>
          <PostpartumSettings inline postpartumSince={postpartumSince} postpartumBreastfeeding={postpartumBreastfeeding}
            pregnantSince={pregnantSince} a={a} saveAll={saveAll} onPostpartumClear={onPostpartumClear} onPregnancyEnd={onPregnancyEnd} calSystem={calSystem} />
        </DisclosureRow>

        {/* Gated on perimenopauseFlag OR having MRS history (fixed 2026-08-22, IA review) — this
            instrument targets peri-/post-menopausal symptoms specifically, so the flag is still
            what makes it relevant to a NEW user, but this page's own header states "DEMOTE, DON'T
            HIDE (§9)". A flag toggled off (she reconsiders her life-stage answer) used to make the
            row, and her own already-recorded assessments, unreachable outright — the one hard hide
            on an otherwise demote-only page. The history check keeps it reachable for exactly the
            user who'd otherwise lose access to data she already entered. */}
        {(perimenopauseFlag || (Array.isArray(mrsAssessments) && mrsAssessments.length > 0)) && (
          // Stays a page: an 11-item questionnaire plus her history is too long to open in place.
          <PageLinkRow className="settings-row-mrs"
            label={t('profileSettings.mrs.label')}
            desc={t('profileSettings.mrs.desc')}
            onClick={onOpenMrsSettings}
          />
        )}
      </div>

      {/* --- Card 2: contraception ----------------------------------------------------------- */}
      <div className="card profile-card-contraception">
        {/* No Row label here: ContraceptionControl draws its OWN «پیشگیری از بارداری» heading, and
            adding one above it rendered the same title twice in a row. The cross-reference note goes
            underneath instead, where it reads as a footnote rather than competing with the title. */}
        <div style={{ padding: '2px 2px 0' }}>
          <ContraceptionControl contraception={contraception} a={a}
            onContraceptionSet={onContraceptionSet} onContraceptionStop={onContraceptionStop}
            onMissedDoseToggle={onMissedDoseToggle} onOpenArticle={onOpenWikiArticle}
            contraceptionHistory={contraceptionHistory} onContraceptionSinceChange={onContraceptionSinceChange}
            calSystem={calSystem}/>
        </div>
        {/* Hairline above it so this reads as a footnote on the card rather than a second dim hint
            stacked directly under the control's own one. */}
        <div className="notif-desc" style={{ margin: '14px 2px 2px', paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          {t('profileSettings.contraception.crossRefNote')}
        </div>
      </div>

      {/* --- Card 3: intent + goal — what she wants tracked ---------------------------------- */}
      <div className="card profile-card-intents">
        {/* .symptom-grid, not flex-wrap. Free wrapping gave eight chips of eight different widths a
            ragged staircase with no two rows aligned — and this is the page's most important
            question. The grid is the app's existing two-column chip layout (GranularSymptomGrid
            uses it), so these read as the same kind of control the rest of the app already uses. */}
        <Field className="profile-field-intents" label={t('profileSettings.intents.label')} desc={t('profileSettings.intents.desc')}>
          <div className="symptom-grid" style={{ marginTop: 0 }}>
            {INTENT_OPTIONS.map(({ id, labelKey }) => (
              <button key={id} type="button"
                className={'symp-chip' + (intents.includes(id) ? ' active' : '')}
                aria-pressed={intents.includes(id)}
                onClick={() => setIntents(toggleIntent(intents, id))}>
                {t(labelKey)}
              </button>
            ))}
          </div>
          {/* §11.5. Onboarding follows «شناختن روزهای پرخطر بارداری» with the mandatory FAM safety
              gate; this page has no next screen, so ticking the chip wrote `intents`, reordered
              some tabs, and did nothing else — while looking like the app had taken the concern on
              board. The honest fix is not a second confirm() here (that would gate a priority chip
              behind a clinical warning it doesn't earn) but a pointer to the control one row down
              that DOES change behaviour and DOES carry the warning. Shown only while the gap is
              real, so it disappears the moment she acts on it.
              NOT-YET-NATIVE-SPEAKER-REVIEWED — see ../AGENTS.md's clinical-copy list. */}
          {intents.includes('avoid') && trackingGoal !== 'prevent' && (
            <div className="note" style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.8 }}>
              {t('profileSettings.intents.avoidFamHint')}
            </div>
          )}
        </Field>

        <Field className="profile-field-goal" label={t('profileSettings.goal.label')} desc={t('profileSettings.goal.desc')}>
          <div className="seg-toggle" style={{ width: '100%' }}>
            <button className={trackingGoal === 'track' ? 'on' : ''} onClick={() => setGoal('track')}>{t('profileSettings.goal.track')}</button>
            <button className={trackingGoal === 'prevent' ? 'on' : ''} onClick={() => setGoal('prevent')}>{t('profileSettings.goal.prevent')}</button>
            <button className={trackingGoal === 'conceive' ? 'on' : ''} onClick={() => setGoal('conceive')}>{t('profileSettings.goal.conceive')}</button>
          </div>
        </Field>

        {/* In place (2026-09-23): one grid of chips. */}
        <DisclosureRow id="symptoms" className="settings-row-symptoms"
          label={t('profileSettings.symptomSettings.label')} desc={t('profileSettings.symptomSettings.desc')}>
          <SymptomSettings inline enabledSymptoms={enabledSymptoms} saveAll={saveAll} />
        </DisclosureRow>

        {/* DRSP: promoted next to «الگو داشتن علائم» rather than sitting in a generic settings card.
            Still an explicit opt-in with its own consent copy — the intent chip promotes it, it does
            not switch it on (see buildProfileWrites' comment in profileControls.js). */}
        {/* Button BELOW the paragraph, not beside it: as a trailing control it squeezed a
            three-line explanation into ~60% width and left the button floating against the middle
            of it. This is the one row here whose description is a real paragraph. */}
        <Field className="profile-field-drsp" label={t('profileSettings.drsp.label')} last
          desc={drspEnabled ? t('profileSettings.drsp.active')
            : t('profileSettings.drsp.inactive')}>
          <button className={'btn btn-sm ' + (drspEnabled ? 'btn-ghost' : 'btn-signal')} style={{ width: '100%', fontSize: 13 }}
            onClick={() => { saveAll({ drspEnabled: !drspEnabled }); if (ping) ping(drspEnabled ? t('profileSettings.drsp.disabledPing') : t('profileSettings.drsp.enabledPing')); }}>
            {drspEnabled ? t('profileSettings.drsp.disableAction') : t('profileSettings.drsp.enableAction')}
          </button>
        </Field>
      </div>

      <div style={{ height: 24 }}/>
    </div>
  );
}

export { ProfileSettings };
