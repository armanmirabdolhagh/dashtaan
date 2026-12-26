// Blu-style Interactive Spotlight & CoachMarks Walkthrough System
// Highlights on-screen UI targets dynamically with smooth spotlight cutouts and floating RTL tooltips.
import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import { useFocusTrap, scrollIntoViewSafe } from './lib.js';
import { helpScreensFor } from './HelpGuideModal.jsx';
import { t } from './i18n.js';
import { toLocaleDigits } from './format.js';
import { arrowKeyStep } from './locale-core.js';

/**
 * Resolves target elements sequentially by priority from a comma-separated selector string.
 * Evaluates selectors in order of declaration rather than document DOM order.
 */
export function findTargetElement(selectorStr) {
  if (!selectorStr || typeof selectorStr !== 'string') return null;
  const selectors = selectorStr.split(',').map(s => s.trim()).filter(Boolean);
  for (const sel of selectors) {
    try {
      const el = document.querySelector(sel);
      if (el && typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        // Target must have physical dimensions
        if (rect.width > 0 && rect.height > 0) {
          return el;
        }
      }
    } catch {
      // Ignore query errors and proceed to fallback selector
    }
  }
  return null;
}

export function SpotlightTour({ screenId = 'calendar', onClose, onOpenCatalog, isDecoy = false }) {
  const trap = useFocusTrap(true, onClose);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const cardRef = useRef(null);
  const [cardHeight, setCardHeight] = useState(220);

  const screens = helpScreensFor(isDecoy);
  const screenData = screens.find(s => s.id === screenId) || screens[0];
  const steps = screenData.steps || [];
  const totalSteps = steps.length;
  const safeIndex = Math.min(currentStepIndex, Math.max(0, totalSteps - 1));
  const currentStep = steps[safeIndex] || steps[0] || {};
  const stepNumber = safeIndex + 1;

  // Lock body scroll while spotlight is active to prevent cutout drift
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Measure card height when step or content changes
  useLayoutEffect(() => {
    if (cardRef.current) {
      const h = cardRef.current.offsetHeight;
      if (h > 50) setCardHeight(h);
    }
  }, [safeIndex, currentStep.titleKey, currentStep.descKey, currentStep.tipKey]);

  // Measure target element position
  const measureTarget = useCallback(() => {
    if (!currentStep.selector) {
      setTargetRect({ isFallback: true });
      return;
    }

    const el = findTargetElement(currentStep.selector);
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const padding = 6;
        setTargetRect({
          top: Math.max(0, rect.top - padding),
          left: Math.max(0, rect.left - padding),
          width: rect.width + padding * 2,
          height: rect.height + padding * 2,
          borderRadius: 14,
          isFallback: false,
        });
        return;
      }
    }

    setTargetRect({ isFallback: true });
  }, [currentStep.selector]);

  // Scroll into view on step change, and smoothly track element position while scrolling settles
  useEffect(() => {
    if (!currentStep.selector) {
      setTargetRect({ isFallback: true });
      return;
    }

    const el = findTargetElement(currentStep.selector);
    if (el) {
      scrollIntoViewSafe(el, { nudge: true });
    }

    measureTarget();

    // Re-measure across RAF frames and after scroll settles
    let rafId;
    const startTime = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const poll = (now) => {
      measureTarget();
      const current = typeof now === 'number' ? now : (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
      if ((current - startTime) < 400 && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(poll);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(poll);
    }
    const timer = setTimeout(measureTarget, 350);
    if (timer && typeof timer.unref === 'function') {
      timer.unref();
    }

    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      clearTimeout(timer);
    };
  }, [safeIndex, currentStep.selector, measureTarget]);

  // Recalculate bounding box on window resize or user scroll without auto-scrolling
  useEffect(() => {
    const handleRecalc = () => {
      measureTarget();
    };

    window.addEventListener('resize', handleRecalc);
    window.addEventListener('scroll', handleRecalc, true);
    return () => {
      window.removeEventListener('resize', handleRecalc);
      window.removeEventListener('scroll', handleRecalc, true);
    };
  }, [measureTarget]);

  const handleNext = useCallback(() => {
    setCurrentStepIndex(prev => {
      const next = prev + 1;
      if (next < totalSteps) return next;
      onClose();
      return prev;
    });
  }, [totalSteps, onClose]);

  const handlePrev = useCallback(() => {
    setCurrentStepIndex(prev => Math.max(0, prev - 1));
  }, []);

  // Keyboard navigation: arrows step in the reading direction (arrowKeyStep), Escape closes
  // Uses ref to guarantee zero stale closures during rapid key navigation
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

  // Compute floating tooltip placement relative to spotlight cutout
  const isFallback = !targetRect || targetRect.isFallback;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let cardStyle = {};

  if (!isFallback && targetRect) {
    const roomBelow = vh - (targetRect.top + targetRect.height);
    const roomAbove = targetRect.top;

    if (roomBelow >= cardHeight + 16) {
      // Place below target
      cardStyle = {
        top: `${Math.round(targetRect.top + targetRect.height + 10)}px`,
      };
    } else if (roomAbove >= cardHeight + 16) {
      // Place above target
      cardStyle = {
        top: `${Math.max(12, Math.round(targetRect.top - cardHeight - 10))}px`,
      };
    } else {
      // Not enough room above or below; pin to bottom of viewport
      cardStyle = {
        bottom: '16px',
      };
    }
  }

  return (
    <div
      className={`spotlight-overlay${isFallback ? ' is-fallback-backdrop' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('helpGuide.tour.ariaLabel')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Dynamic Cutout Halo around Target */}
      {!isFallback && targetRect && (
        <div
          className="spotlight-cutout"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            borderRadius: targetRect.borderRadius || 14,
          }}
          aria-hidden="true"
        />
      )}

      {/* Floating Coach Mark Card */}
      <div
        ref={(el) => {
          cardRef.current = el;
          if (trap) {
            if (typeof trap === 'function') trap(el);
            else if (trap.current !== undefined) trap.current = el;
          }
        }}
        className={`spotlight-card${isFallback ? ' is-centered' : ''}`}
        style={cardStyle}
        aria-label={t('helpGuide.tour.targetAria', { title: t(currentStep.titleKey) })}
      >
        {/* No pointer arrow (removed 2026-11-14): the card scrolls (overflow-y:auto), so an arrow
            drawn 8px outside it was always clipped and never showed. Android draws none either. */}
        {/* Top bar: segmented progress on the leading edge, Skip + Next on the trailing edge.
            Progress segments double as step tabs, so they stay real buttons. */}
        <div className="spotlight-topbar">
          <div className="spotlight-progress" role="tablist" aria-label={t('helpGuide.modal.stepIndicatorAriaLabel')}>
            {steps.map((_, idx) => (
              <button
                key={idx + 1}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={t('helpGuide.modal.stepDotAriaLabel', {
                  step: toLocaleDigits(idx + 1),
                  total: toLocaleDigits(totalSteps),
                })}
                className={`spotlight-seg${idx === safeIndex ? ' is-active' : ''}`}
                onClick={() => setCurrentStepIndex(idx)}
              />
            ))}
          </div>

          <div className="spotlight-topbar-actions">
            <button
              type="button"
              className="spotlight-skip-btn"
              onClick={onClose}
              aria-label={t('helpGuide.modal.closeAriaLabel')}
            >
              {t('helpGuide.tour.skipButton')}
            </button>

            <button
              type="button"
              className="spotlight-next-btn"
              onClick={handleNext}
            >
              {stepNumber === totalSteps ? t('helpGuide.modal.finishButton') : t('helpGuide.modal.nextButton')}
            </button>
          </div>
        </div>

        {/* Content Body with smooth transition */}
        <div key={safeIndex} className="spotlight-body-content">
          <h3 className="spotlight-title">{t(currentStep.titleKey)}</h3>
          <p className="spotlight-desc">{t(currentStep.descKey)}</p>

          {currentStep.tipKey && (
            <div className="spotlight-pro-tip">
              <span className="spotlight-tip-icon" aria-hidden="true">{t('helpGuide.tip.bulbGlyph')}</span>
              <span className="spotlight-tip-text">{t(currentStep.tipKey)}</span>
            </div>
          )}

          {onOpenCatalog && (
            <button
              type="button"
              className="spotlight-catalog-link"
              onClick={() => {
                onClose();
                onOpenCatalog(screenId);
              }}
            >
              {t('helpGuide.tour.openCatalog')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
