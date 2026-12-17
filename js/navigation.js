/* ==========================================================================
   THREE LEGEND — Site navigation
   Sticky header state + mobile menu behaviour.
   ========================================================================== */

(function () {
  'use strict';

  function init() {
    var header = document.getElementById('siteHeader');
    if (!header) return;

    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('navMenu');
    var desktop = window.matchMedia ? window.matchMedia('(min-width: 901px)') : null;

    function isOpen() {
      return header.classList.contains('is-open');
    }

    function setOpen(open) {
      header.classList.toggle('is-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function close() {
      if (isOpen()) setOpen(false);
    }

    if (toggle && menu) {
      toggle.addEventListener('click', function (event) {
        event.stopPropagation();
        setOpen(!isOpen());
      });

      menu.addEventListener('click', function (event) {
        var link = event.target && event.target.closest ? event.target.closest('a') : null;
        if (link) close();
      });

      document.addEventListener('click', function (event) {
        if (!isOpen()) return;
        if (header.contains(event.target)) return;
        close();
      });

      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && isOpen()) {
          close();
          toggle.focus();
        }
      });

      if (desktop) {
        var onBreakpoint = function () {
          if (desktop.matches) close();
        };
        if (desktop.addEventListener) desktop.addEventListener('change', onBreakpoint);
        else if (desktop.addListener) desktop.addListener(onBreakpoint);
      }
    }

    var ticking = false;
    function updateScrolled() {
      ticking = false;
      header.classList.toggle('is-scrolled', window.pageYOffset > 10);
    }

    window.addEventListener(
      'scroll',
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(updateScrolled);
      },
      { passive: true }
    );

    updateScrolled();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
