/**
 * MoneyMind — Educational components (client-side behavior).
 *
 * Handles two patterns:
 *   1. Term tooltips:    ⓘ icon → short tooltip → "Learn more" → detail view
 *   2. Why expandables:  "Why this recommendation?" → collapsed reasoning
 *
 * Designed for vanilla JS, no dependencies. Uses event delegation so that
 * dynamically-added content (e.g., new findings loaded via fetch) works
 * without re-binding handlers.
 */

(function () {
  'use strict';

  // ============================================================
  // Term tooltips
  // ============================================================

  /**
   * Close all open tooltips except the one passed in (if any).
   * Called when a new tooltip opens or when clicking outside.
   */
  function closeAllTooltips(except) {
    document.querySelectorAll('.mm-term[data-open="true"]').forEach(function (term) {
      if (term !== except) {
        term.removeAttribute('data-open');
        const icon = term.querySelector('.mm-term-icon');
        if (icon) icon.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /**
   * Open the detail modal for a term. Reuses the .mm-term-detail element
   * already in the DOM (rendered by the EJS partial).
   */
  function openTermDetail(termWrapper) {
    const detail = termWrapper.querySelector('.mm-term-detail');
    if (!detail) return;
    detail.removeAttribute('hidden');
    // Move focus to the close button for keyboard users.
    const closeBtn = detail.querySelector('.mm-term-detail-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeTermDetail(detail) {
    if (!detail) return;
    detail.setAttribute('hidden', '');
  }

  // Event delegation: listen on document, dispatch based on what was clicked.
  document.addEventListener('click', function (event) {
    const target = event.target;

    // Click on ⓘ icon → toggle tooltip
    if (target.matches('.mm-term-icon')) {
      const termWrapper = target.closest('.mm-term');
      if (!termWrapper) return;
      const isOpen = termWrapper.getAttribute('data-open') === 'true';
      closeAllTooltips(isOpen ? null : termWrapper);
      if (isOpen) {
        termWrapper.removeAttribute('data-open');
        target.setAttribute('aria-expanded', 'false');
      } else {
        termWrapper.setAttribute('data-open', 'true');
        target.setAttribute('aria-expanded', 'true');
      }
      event.stopPropagation();
      return;
    }

    // Click on "Learn more" → open detail modal, close tooltip
    if (target.matches('.mm-term-learn-more')) {
      const termWrapper = target.closest('.mm-term');
      if (!termWrapper) return;
      closeAllTooltips();
      openTermDetail(termWrapper);
      event.stopPropagation();
      return;
    }

    // Click on detail close button → close modal
    if (target.matches('.mm-term-detail-close')) {
      const detail = target.closest('.mm-term-detail');
      closeTermDetail(detail);
      event.stopPropagation();
      return;
    }

    // Click on backdrop of detail modal → close modal
    if (target.matches('.mm-term-detail')) {
      closeTermDetail(target);
      return;
    }

    // Click anywhere else → close all open tooltips
    closeAllTooltips();
  });

  // Escape key closes any open tooltip or detail modal.
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    const openDetail = document.querySelector('.mm-term-detail:not([hidden])');
    if (openDetail) {
      closeTermDetail(openDetail);
      return;
    }
    closeAllTooltips();
  });


  // ============================================================
  // Why expandables
  // ============================================================

  document.addEventListener('click', function (event) {
    const toggle = event.target.closest('.mm-why-toggle');
    if (!toggle) return;
    const why = toggle.closest('.mm-why');
    if (!why) return;
    const content = why.querySelector('.mm-why-content');
    if (!content) return;

    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    if (isOpen) {
      toggle.setAttribute('aria-expanded', 'false');
      content.setAttribute('hidden', '');
    } else {
      toggle.setAttribute('aria-expanded', 'true');
      content.removeAttribute('hidden');
    }
  });

})();
