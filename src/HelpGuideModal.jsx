import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useFocusTrap, scrollIntoViewSafe } from './lib.js';
import {
  IcoCal, IcoInsight, IcoGame, IcoData, IcoSettings, IcoBell,
  IcoBriefcase, IcoMicroscope, IcoUserCircle, IcoSymptoms, IcoHeart,
  IcoNote, IcoLock, IcoRefreshDown, IcoArrowCircleLeft, IcoArrowCircleRight, IcoSelfCheck
} from './icons.jsx';
import { t } from './i18n.js';
import { toLocaleDigits } from './format.js';
import { arrowKeyStep } from './locale-core.js';

export const HELP_SCREENS = [
  {
    id: 'calendar',
    icon: IcoCal,
    labelKey: 'helpGuide.screens.calendar.title',
    subKey: 'helpGuide.screens.calendar.subtitle',
    steps: [
      {
        selector: '.cycle-headline-block, .cal-section, .cal-head',
        titleKey: 'helpGuide.screens.calendar.step1.title',
        descKey: 'helpGuide.screens.calendar.step1.desc',
        tipKey: 'helpGuide.screens.calendar.step1.tip',
      },
      {
        selector: '.cal-grid, .cal-grid-wrap, .cal-section',
        titleKey: 'helpGuide.screens.calendar.step3.title',
        descKey: 'helpGuide.screens.calendar.step3.desc',
        tipKey: 'helpGuide.screens.calendar.step3.tip',
      },
      {
        selector: '.cal-legend, .cal-section',
        titleKey: 'helpGuide.screens.calendar.step4.title',
        descKey: 'helpGuide.screens.calendar.step4.desc',
        tipKey: 'helpGuide.screens.calendar.step4.tip',
      },
    ],
  },
  {
    id: 'insights',
    icon: IcoInsight,
    labelKey: 'helpGuide.screens.insights.title',
    subKey: 'helpGuide.screens.insights.subtitle',
    steps: [
      {
        selector: '.cycle-chip-row, .cycle-tiles',
        titleKey: 'helpGuide.screens.insights.step1.title',
        descKey: 'helpGuide.screens.insights.step1.desc',
        tipKey: 'helpGuide.screens.insights.step1.tip',
      },
      {
        selector: '.cycle-tiles, .cycle-summary-title',
        titleKey: 'helpGuide.screens.insights.step2.title',
        descKey: 'helpGuide.screens.insights.step2.desc',
        tipKey: 'helpGuide.screens.insights.step2.tip',
      },
      {
        selector: '.disclosure-header, .card:has(.disclosure-header)',
        titleKey: 'helpGuide.screens.insights.step3.title',
        descKey: 'helpGuide.screens.insights.step3.desc',
        tipKey: 'helpGuide.screens.insights.step3.tip',
      },
      {
        selector: '.yr-card, .hist-row-btn, .disclosure-header',
        titleKey: 'helpGuide.screens.insights.step4.title',
        descKey: 'helpGuide.screens.insights.step4.desc',
        tipKey: 'helpGuide.screens.insights.step4.tip',
      },
    ],
  },
  {
    id: 'games',
    icon: IcoGame,
    labelKey: 'helpGuide.screens.games.title',
    subKey: 'helpGuide.screens.games.subtitle',
    steps: [
      {
        selector: '[data-game="breathing"], .games-hub-head',
        titleKey: 'helpGuide.screens.games.step1.title',
        descKey: 'helpGuide.screens.games.step1.desc',
        tipKey: 'helpGuide.screens.games.step1.tip',
      },
      {
        selector: '[data-game="listen"], .game-card-listen',
        titleKey: 'helpGuide.screens.games.step2.title',
        descKey: 'helpGuide.screens.games.step2.desc',
        tipKey: 'helpGuide.screens.games.step2.tip',
      },
      {
        selector: '[data-game="grounding"], .game-card-grounding',
        titleKey: 'helpGuide.screens.games.step3.title',
        descKey: 'helpGuide.screens.games.step3.desc',
        tipKey: 'helpGuide.screens.games.step3.tip',
      },
      {
        selector: '[data-game="versus"], .game-card-versus',
        titleKey: 'helpGuide.screens.games.step4.title',
        descKey: 'helpGuide.screens.games.step4.desc',
        tipKey: 'helpGuide.screens.games.step4.tip',
      },
    ],
  },
  {
    id: 'data',
    icon: IcoData,
    labelKey: 'helpGuide.screens.data.title',
    subKey: 'helpGuide.screens.data.subtitle',
    steps: [
      {
        selector: '.data-row-visitprep, [data-row-id="visitprep"]',
        titleKey: 'helpGuide.screens.data.step1.title',
        descKey: 'helpGuide.screens.data.step1.desc',
        tipKey: 'helpGuide.screens.data.step1.tip',
      },
      {
        selector: '.data-row-backup, .data-row-encrypted, [data-row-id="backup"]',
        titleKey: 'helpGuide.screens.data.step2.title',
        descKey: 'helpGuide.screens.data.step2.desc',
        tipKey: 'helpGuide.screens.data.step2.tip',
      },
      {
        selector: '.data-row-doctor, .data-row-test, [data-row-id="doctor"]',
        titleKey: 'helpGuide.screens.data.step4.title',
        descKey: 'helpGuide.screens.data.step4.desc',
        tipKey: 'helpGuide.screens.data.step4.tip',
      },
    ],
  },
  {
    id: 'doctor',
    icon: IcoBriefcase,
    labelKey: 'helpGuide.screens.doctor.title',
    subKey: 'helpGuide.screens.doctor.subtitle',
    steps: [
      {
        selector: '.archive-doctor-card, .archive-form, .archive-subtabs',
        titleKey: 'helpGuide.screens.doctor.step1.title',
        descKey: 'helpGuide.screens.doctor.step1.desc',
        tipKey: 'helpGuide.screens.doctor.step1.tip',
      },
      {
        selector: '.archive-record, .archive-form, .archive-subtabs',
        titleKey: 'helpGuide.screens.doctor.step2.title',
        descKey: 'helpGuide.screens.doctor.step2.desc',
        tipKey: 'helpGuide.screens.doctor.step2.tip',
      },
      {
        selector: '.archive-add-fab, .archive-toolbar, .archive-list-head',
        titleKey: 'helpGuide.screens.doctor.step3.title',
        descKey: 'helpGuide.screens.doctor.step3.desc',
        tipKey: 'helpGuide.screens.doctor.step3.tip',
      },
    ],
  },
  {
    id: 'tests',
    icon: IcoMicroscope,
    labelKey: 'helpGuide.screens.tests.title',
    subKey: 'helpGuide.screens.tests.subtitle',
    steps: [
      {
        selector: '.archive-record, .archive-form, .archive-list-head',
        titleKey: 'helpGuide.screens.tests.step1.title',
        descKey: 'helpGuide.screens.tests.step1.desc',
        tipKey: 'helpGuide.screens.tests.step1.tip',
      },
      {
        selector: '.archive-icon-btn, .archive-record-lead, .archive-form',
        titleKey: 'helpGuide.screens.tests.step2.title',
        descKey: 'helpGuide.screens.tests.step2.desc',
        tipKey: 'helpGuide.screens.tests.step2.tip',
      },
      {
        selector: '.archive-add-fab, .archive-toolbar, .archive-list-head',
        titleKey: 'helpGuide.screens.tests.step3.title',
        descKey: 'helpGuide.screens.tests.step3.desc',
        tipKey: 'helpGuide.screens.tests.step3.tip',
      },
    ],
  },
  {
    // Breast self-check page (2026-09-26). No step mentions decoy mode: help is readable in the
    // decoy view too, and naming that mode there would announce it.
    id: 'breastCheck',
    icon: IcoSelfCheck,
    labelKey: 'helpGuide.screens.breastCheck.title',
    subKey: 'helpGuide.screens.breastCheck.subtitle',
    steps: [
      {
        selector: '.bc-status-line, .bc-status',
        titleKey: 'helpGuide.screens.breastCheck.step1.title',
        descKey: 'helpGuide.screens.breastCheck.step1.desc',
        tipKey: 'helpGuide.screens.breastCheck.step1.tip',
      },
      {
        selector: '.bc-actions, .bc-form, .bc-status',
        titleKey: 'helpGuide.screens.breastCheck.step2.title',
        descKey: 'helpGuide.screens.breastCheck.step2.desc',
        tipKey: 'helpGuide.screens.breastCheck.step2.tip',
      },
      {
        selector: '.bc-steps, .bc-section',
        titleKey: 'helpGuide.screens.breastCheck.step3.title',
        descKey: 'helpGuide.screens.breastCheck.step3.desc',
        tipKey: 'helpGuide.screens.breastCheck.step3.tip',
      },
    ],
  },
  {
    id: 'notifications',
    icon: IcoBell,
    labelKey: 'helpGuide.screens.notifications.title',
    subKey: 'helpGuide.screens.notifications.subtitle',
    steps: [
      {
        selector: '.notif-tab .ncard, .notif-section-label',
        titleKey: 'helpGuide.screens.notifications.step1.title',
        descKey: 'helpGuide.screens.notifications.step1.desc',
        tipKey: 'helpGuide.screens.notifications.step1.tip',
      },
      {
        selector: '.ncard:has(.ncard-action), .notif-tab .ncard',
        titleKey: 'helpGuide.screens.notifications.step2.title',
        descKey: 'helpGuide.screens.notifications.step2.desc',
        tipKey: 'helpGuide.screens.notifications.step2.tip',
      },
      {
        selector: '.ncard-old, .notif-divider',
        titleKey: 'helpGuide.screens.notifications.step3.title',
        descKey: 'helpGuide.screens.notifications.step3.desc',
        tipKey: 'helpGuide.screens.notifications.step3.tip',
      },
    ],
  },
  {
    id: 'settings',
    icon: IcoSettings,
    labelKey: 'helpGuide.screens.settings.title',
    subKey: 'helpGuide.screens.settings.subtitle',
    steps: [
      {
        selector: '.settings-row-calendar, .settings-row-language, [data-setting="calendar"]',
        titleKey: 'helpGuide.screens.settings.step1.title',
        descKey: 'helpGuide.screens.settings.step1.desc',
        tipKey: 'helpGuide.screens.settings.step1.tip',
      },
      {
        selector: '.settings-row-theme, [data-setting="theme"]',
        titleKey: 'helpGuide.screens.settings.step2.title',
        descKey: 'helpGuide.screens.settings.step2.desc',
        tipKey: 'helpGuide.screens.settings.step2.tip',
      },
      {
        selector: '.settings-card-subpages, .settings-row-profile, .settings-row-link',
        titleKey: 'helpGuide.screens.settings.step3.title',
        descKey: 'helpGuide.screens.settings.step3.desc',
        tipKey: 'helpGuide.screens.settings.step3.tip',
      },
      {
        selector: '.settings-row-lock, [data-setting="lock"]',
        hiddenUnderDecoy: true,
                titleKey: 'helpGuide.screens.data.step3.title',
        descKey: 'helpGuide.screens.data.step3.desc',
        tipKey: 'helpGuide.screens.data.step3.tip',
      },
    ],
  },
  {
    id: 'profileSettings',
    icon: IcoUserCircle,
    labelKey: 'helpGuide.screens.profileSettings.title',
    subKey: 'helpGuide.screens.profileSettings.subtitle',
    steps: [
      {
        selector: '.profile-card-lifestage, .notif-page-base .card:first-of-type',
        titleKey: 'helpGuide.screens.profileSettings.step1.title',
        descKey: 'helpGuide.screens.profileSettings.step1.desc',
        tipKey: 'helpGuide.screens.profileSettings.step1.tip',
      },
      {
        selector: '.profile-field-intents, .profile-card-intents, .notif-page-base .card:nth-of-type(3)',
        titleKey: 'helpGuide.screens.profileSettings.step2.title',
        descKey: 'helpGuide.screens.profileSettings.step2.desc',
        tipKey: 'helpGuide.screens.profileSettings.step2.tip',
      },
      {
        selector: '.profile-card-contraception, .notif-page-base .card:nth-of-type(2)',
        titleKey: 'helpGuide.screens.profileSettings.step3.title',
        descKey: 'helpGuide.screens.profileSettings.step3.desc',
        tipKey: 'helpGuide.screens.profileSettings.step3.tip',
      },
      {
        selector: '.profile-field-drsp, .profile-card-intents, .notif-page-base .card:last-of-type',
        titleKey: 'helpGuide.screens.profileSettings.step4.title',
        descKey: 'helpGuide.screens.profileSettings.step4.desc',
        tipKey: 'helpGuide.screens.profileSettings.step4.tip',
      },
    ],
  },
  {
    id: 'notificationSettings',
    icon: IcoBell,
    labelKey: 'helpGuide.screens.notificationSettings.title',
    subKey: 'helpGuide.screens.notificationSettings.subtitle',
    steps: [
      {
        selector: '.notif-row-period, .notif-row-pms, .notif-row-ovulation, .notification-settings-page .notif-row:nth-of-type(2)',
        titleKey: 'helpGuide.screens.notificationSettings.step1.title',
        descKey: 'helpGuide.screens.notificationSettings.step1.desc',
        tipKey: 'helpGuide.screens.notificationSettings.step1.tip',
      },
      {
        selector: '.notif-row-dailyLog, .notif-row-doctorVisit, .notification-settings-page .notif-row:nth-of-type(5)',
        titleKey: 'helpGuide.screens.notificationSettings.step2.title',
        descKey: 'helpGuide.screens.notificationSettings.step2.desc',
        tipKey: 'helpGuide.screens.notificationSettings.step2.tip',
      },
      {
        selector: '.notif-row-hide-content, .notification-settings-page .notif-row:first-of-type',
        titleKey: 'helpGuide.screens.notificationSettings.step3.title',
        descKey: 'helpGuide.screens.notificationSettings.step3.desc',
        tipKey: 'helpGuide.screens.notificationSettings.step3.tip',
      },
    ],
  },
  {
    id: 'symptomSettings',
    icon: IcoSymptoms,
    labelKey: 'helpGuide.screens.symptomSettings.title',
    subKey: 'helpGuide.screens.symptomSettings.subtitle',
    steps: [
      {
        selector: '.symptom-grid, .notif-page .card',
        titleKey: 'helpGuide.screens.symptomSettings.step1.title',
        descKey: 'helpGuide.screens.symptomSettings.step1.desc',
        tipKey: 'helpGuide.screens.symptomSettings.step1.tip',
      },
      {
        selector: '.notif-page-head, .notif-page',
        titleKey: 'helpGuide.screens.symptomSettings.step2.title',
        descKey: 'helpGuide.screens.symptomSettings.step2.desc',
        tipKey: 'helpGuide.screens.symptomSettings.step2.tip',
      },
    ],
  },
  {
    id: 'postpartumSettings',
    icon: IcoHeart,
    labelKey: 'helpGuide.screens.postpartumSettings.title',
    subKey: 'helpGuide.screens.postpartumSettings.subtitle',
    steps: [
      {
        selector: '.notif-page .card:first-of-type, .notif-page',
        titleKey: 'helpGuide.screens.postpartumSettings.step1.title',
        descKey: 'helpGuide.screens.postpartumSettings.step1.desc',
        tipKey: 'helpGuide.screens.postpartumSettings.step1.tip',
      },
      {
        selector: '.notif-page .card:nth-of-type(2), .notif-page',
        titleKey: 'helpGuide.screens.postpartumSettings.step2.title',
        descKey: 'helpGuide.screens.postpartumSettings.step2.desc',
        tipKey: 'helpGuide.screens.postpartumSettings.step2.tip',
      },
    ],
  },
  {
    id: 'mrsSettings',
    icon: IcoNote,
    labelKey: 'helpGuide.screens.mrsSettings.title',
    subKey: 'helpGuide.screens.mrsSettings.subtitle',
    steps: [
      {
        selector: '.notif-page .card, .notif-page .btn-signal, .notif-page',
        titleKey: 'helpGuide.screens.mrsSettings.step1.title',
        descKey: 'helpGuide.screens.mrsSettings.step1.desc',
        tipKey: 'helpGuide.screens.mrsSettings.step1.tip',
      },
      {
        selector: '.notif-page .notif-row, .notif-page .card, .notif-page',
        titleKey: 'helpGuide.screens.mrsSettings.step2.title',
        descKey: 'helpGuide.screens.mrsSettings.step2.desc',
        tipKey: 'helpGuide.screens.mrsSettings.step2.tip',
      },
    ],
  },
  {
    id: 'privacy',
    icon: IcoLock,
    labelKey: 'helpGuide.screens.privacy.title',
    subKey: 'helpGuide.screens.privacy.subtitle',
    steps: [
      {
        selector: '.drawer-inner ul, .drawer-inner, .drawer',
        titleKey: 'helpGuide.screens.privacy.step1.title',
        descKey: 'helpGuide.screens.privacy.step1.desc',
        tipKey: 'helpGuide.screens.privacy.step1.tip',
      },
      {
        selector: '.drawer-inner ul li:nth-child(4), .drawer-inner ul, .drawer-inner',
        titleKey: 'helpGuide.screens.privacy.step2.title',
        descKey: 'helpGuide.screens.privacy.step2.desc',
        tipKey: 'helpGuide.screens.privacy.step2.tip',
      },
    ],
  },
];

/** The help screens, without the steps that name the decoy PIN while the decoy view is open (2026-12-23, fix list P6). */
export function helpScreensFor(isDecoy) {
  if (!isDecoy) return HELP_SCREENS;
  return HELP_SCREENS.map(screen => ({ ...screen, steps: screen.steps.filter(step => !step.hiddenUnderDecoy) }));
}

export function HelpGuideModal({ initialScreen = 'calendar', onClose, isDecoy = false }) {
  const screens = helpScreensFor(isDecoy);
  const trap = useFocusTrap(true, onClose);
  const [selectedScreenId, setSelectedScreenId] = useState(() => {
    const exists = screens.some(s => s.id === initialScreen);
    return exists ? initialScreen : 'calendar';
  });
  const [currentStep, setCurrentStep] = useState(1);
  const chipsScrollRef = useRef(null);

  const activeScreen = screens.find(s => s.id === selectedScreenId) || screens[0];
  const steps = activeScreen.steps || [];
  const totalSteps = steps.length || 1;
  const currentStepData = steps[currentStep - 1] || steps[0] || {};
  const ActiveIcon = activeScreen.icon;

  const handleSelectScreen = (screenId) => {
    if (screenId !== selectedScreenId) {
      setSelectedScreenId(screenId);
      setCurrentStep(1);
    }
  };

  const handleNext = useCallback(() => {
    setCurrentStep(prev => {
      if (prev < totalSteps) return prev + 1;
      onClose();
      return prev;
    });
  }, [totalSteps, onClose]);

  const handlePrev = useCallback(() => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  }, []);

  const handleReplay = useCallback(() => {
    setCurrentStep(1);
  }, []);

  // Keyboard navigation: Left/Right arrows step in the reading direction (arrowKeyStep), Esc closes
  const handlersRef = useRef({ handleNext, handlePrev, onClose });
  useEffect(() => {
    handlersRef.current = { handleNext, handlePrev, onClose };
  }, [handleNext, handlePrev, onClose]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const step = arrowKeyStep(e.key);
      if (step) {
        e.preventDefault();
        if (step === 'next') handlersRef.current.handleNext();
        else handlersRef.current.handlePrev();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handlersRef.current.onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Center active screen chip in the horizontal scroll list on screen switch
  useEffect(() => {
    if (chipsScrollRef.current) {
      const activeBtn = chipsScrollRef.current.querySelector('.help-chip.is-active');
      if (activeBtn) {
        scrollIntoViewSafe(activeBtn);
      }
    }
  }, [selectedScreenId]);

  return (
    <div
      className="drawer-overlay help-guide-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('helpGuide.modal.ariaLabel')}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="drawer help-guide-drawer" ref={trap}>
        <div className="drawer-handle" aria-hidden="true" />
        <div className="drawer-inner help-guide-inner">
          {/* Header Row */}
          <div className="help-guide-header">
            <div className="help-guide-brand">
              <div className="help-guide-icon-badge" aria-hidden="true">
                <ActiveIcon size={24} />
              </div>
              <div className="help-guide-title-block">
                <div className="help-guide-title">{t(activeScreen.labelKey)}</div>
                <div className="help-guide-subtitle">{t(activeScreen.subKey)}</div>
              </div>
            </div>
            <button
              type="button"
              className="iconbtn help-guide-close-btn"
              aria-label={t('helpGuide.modal.closeAriaLabel')}
              onClick={onClose}
            >
              <span aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>{t('helpGuide.modal.closeGlyph')}</span>
            </button>
          </div>

          {/* Screen Switcher Chips */}
          <div className="help-switcher-chips" ref={chipsScrollRef} role="tablist" aria-label={t('helpGuide.modal.screenSwitcherAriaLabel')}>
            {screens.map(s => {
              const SIcon = s.icon;
              const isActive = s.id === selectedScreenId;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`help-chip${isActive ? ' is-active' : ''}`}
                  onClick={() => handleSelectScreen(s.id)}
                >
                  <SIcon size={15} aria-hidden="true" />
                  <span>{t(s.labelKey)}</span>
                </button>
              );
            })}
          </div>

          {/* Active Walkthrough Step Card */}
          <div className="help-step-card" key={`${activeScreen.id}-${currentStep}`}>
            <div className="help-step-meta">
              <span className="help-step-badge">
                {t('helpGuide.modal.stepBadge', {
                  step: toLocaleDigits(currentStep),
                  total: toLocaleDigits(totalSteps)
                })}
              </span>
              {currentStep > 1 && (
                <button
                  type="button"
                  className="help-replay-link"
                  onClick={handleReplay}
                  aria-label={t('helpGuide.modal.replayAriaLabel')}
                >
                  <IcoRefreshDown size={14} aria-hidden="true" />
                  <span>{t('helpGuide.modal.replayWalkthrough')}</span>
                </button>
              )}
            </div>

            <h3 className="help-step-title">{t(currentStepData.titleKey)}</h3>
            <p className="help-step-desc">{t(currentStepData.descKey)}</p>

            {currentStepData.tipKey && (
              <div className="help-pro-tip">
                <div className="help-pro-tip-tag">
                  <span className="help-tip-bulb" aria-hidden="true">{t('helpGuide.tip.bulbGlyph')}</span>
                  <span className="help-tip-heading">{t('helpGuide.modal.tipLabel')}</span>
                </div>
                <div className="help-pro-tip-text">{t(currentStepData.tipKey)}</div>
              </div>
            )}
          </div>

          {/* Stepper Progress Dots & Actions Footer */}
          <div className="help-guide-footer">
            <div className="help-dots" role="tablist" aria-label={t('helpGuide.modal.stepIndicatorAriaLabel')}>
              {Array.from({ length: totalSteps }, (_, i) => i + 1).map(stepNum => (
                <button
                  key={stepNum}
                  type="button"
                  role="tab"
                  aria-selected={stepNum === currentStep}
                  aria-label={t('helpGuide.modal.stepDotAriaLabel', {
                    step: toLocaleDigits(stepNum),
                    total: toLocaleDigits(totalSteps)
                  })}
                  className={`help-dot${stepNum === currentStep ? ' is-active' : ''}`}
                  onClick={() => setCurrentStep(stepNum)}
                />
              ))}
            </div>

            <div className="help-actions">
              {currentStep > 1 && (
                <button
                  type="button"
                  className="btn btn-quiet help-btn-prev"
                  onClick={handlePrev}
                >
                  <IcoArrowCircleRight size={18} aria-hidden="true" />
                  <span>{t('helpGuide.modal.prevButton')}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-signal help-btn-next"
                onClick={handleNext}
              >
                <span>{currentStep === totalSteps ? t('helpGuide.modal.finishButton') : t('helpGuide.modal.nextButton')}</span>
                {currentStep < totalSteps && <IcoArrowCircleLeft size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

