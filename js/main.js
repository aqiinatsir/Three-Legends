/* ==========================================================================
   THREE LEGEND — Shared UI helpers
   Icons, formatting, toasts, clipboard, scroll reveal, image fallback.
   ========================================================================== */

(function () {
  'use strict';

  var ICONS = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    'arrow-up-right': '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 6 6 6-6 6"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/>',
    shield: '<path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="m9.2 12 2 2 3.7-4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sparkles: '<path d="m12 3 1.8 4.8 4.8 1.8-4.8 1.8L12 16.2l-1.8-4.8L5.4 9.6l4.8-1.8L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/><path d="m5 14 .6 1.4L7 16l-1.4.6L5 18l-.6-1.4L3 16l1.4-.6L5 14Z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 3.8 9A14 14 0 0 1 12 21a14 14 0 0 1-3.8-9A14 14 0 0 1 12 3Z"/>',
    swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M9.5 17.5 21 6V3h-3L6.5 14.5"/><path d="M5 14l4 4"/><path d="m7 17-3 3"/><path d="m3 19 2 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    crown: '<path d="M4 20h16"/><path d="m4 16-2-9 5.2 4L12 4l4.8 7L22 7l-2 9H4Z"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    database: '<ellipse cx="12" cy="5" rx="8.5" ry="3"/><path d="M3.5 5v7c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3V5"/><path d="M3.5 12v7c0 1.66 3.8 3 8.5 3s8.5-1.34 8.5-3v-7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    alert: '<path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14"/><path d="M15 6v14"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
    scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="m5 7-3 7a3.5 3.5 0 0 0 6 0L5 7Z"/><path d="m19 7-3 7a3.5 3.5 0 0 0 6 0l-3-7Z"/><path d="M8 21h8"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.5 14h5M9.5 8h5M17.5 16h5"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2V4Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7V4Z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M10.7 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.3-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.3 6.4L3 16"/><path d="M3 21v-5h5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><path d="M12 14.5v2.5"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8"/><path d="m16 7 3 3"/><path d="m13.5 9.5 2.5 2.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 15-4.5-4.5L6 21"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
    whatsapp: '<path d="M20.5 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.6-4.7a8.4 8.4 0 1 1 15.4-4.2Z"/><path d="M9 8.6c.2 1 .9 2.5 2.2 3.8 1.3 1.3 2.9 2 3.9 2.3.5.1.9-.2 1.1-.6l.5-.9-1.9-.9-.7.7c-.8-.4-1.6-1.1-2.3-1.8-.5-.5-.8-1-.9-1.5l.7-.7-.9-1.9-1 .5c-.4.2-.8.6-.7 1Z"/>',
    discord: '<path d="M8.6 6.2A13 13 0 0 1 12 5.7c1.2 0 2.3.2 3.4.5"/><path d="M8.6 6.2C6.1 7 4.4 8.6 3.7 11.2c-.7 2.6-.6 5.2.3 7.3 1.2 1 2.7 1.7 4.5 2l.8-1.4"/><path d="M15.4 6.2c2.5.8 4.2 2.4 4.9 5 .7 2.6.6 5.2-.3 7.3-1.2 1-2.7 1.7-4.5 2l-.8-1.4"/><path d="M9.4 15.5c1.7.8 3.5.8 5.2 0"/><circle cx="9.4" cy="12.4" r="1"/><circle cx="14.6" cy="12.4" r="1"/>'
  };

  var ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function icon(name, className) {
    var body = ICONS[name] || '';
    var extra = className ? ' ' + className : '';
    return (
      '<svg class="icon-svg' + extra + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ESCAPE_MAP[ch];
    });
  }

  function base() {
    return document.documentElement.getAttribute('data-base') || '';
  }

  function placeholderUrl() {
    return base() + 'assets/images/product-placeholder.svg';
  }

  function formatRupiah(value) {
    var num = Number(value);
    if (!isFinite(num)) return 'Rp—';
    if (num === 0) return 'Gratis';
    return 'Rp' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
  }

  function formatDate(value, withTime) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    var options = { day: '2-digit', month: 'short', year: 'numeric' };
    if (withTime) {
      options.hour = '2-digit';
      options.minute = '2-digit';
    }
    return new Intl.DateTimeFormat('id-ID', options).format(date);
  }

  function formatBytes(bytes) {
    var num = Number(bytes) || 0;
    if (num <= 0) return '0 KB';
    if (num < 1024 * 1024) return Math.max(1, Math.round(num / 1024)) + ' KB';
    return (
      new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num / (1024 * 1024)) + ' MB'
    );
  }

  function getToastRegion() {
    var region = document.getElementById('toastRegion');
    if (!region) {
      region = document.createElement('div');
      region.id = 'toastRegion';
      region.className = 'toast-region';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    return region;
  }

  function toast(message, tone) {
    var variant = tone || 'success';
    var iconName = variant === 'success' ? 'check' : variant === 'info' ? 'info' : 'alert';
    var el = document.createElement('div');
    el.className = 'toast toast--' + variant;
    el.innerHTML = icon(iconName) + '<span></span>';
    el.querySelector('span').textContent = String(message);
    getToastRegion().appendChild(el);

    // Force layout so the entrance transition always plays.
    void el.offsetWidth;
    el.classList.add('is-visible');

    var duration = variant === 'danger' ? 5200 : 3600;
    window.setTimeout(function () {
      el.classList.remove('is-visible');
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    }, duration);
  }

  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);

    var selection = document.getSelection();
    var previousRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    area.select();
    area.setSelectionRange(0, area.value.length);
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(area);

    if (selection && previousRange) {
      selection.removeAllRanges();
      selection.addRange(previousRange);
    }
    return ok;
  }

  function copyText(text) {
    var value = String(text);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard
        .writeText(value)
        .then(function () {
          return true;
        })
        .catch(function () {
          return legacyCopy(value);
        });
    }
    return Promise.resolve(legacyCopy(value));
  }

  function hydrateIcons(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-icon]:not([data-icon-ready])');
    Array.prototype.forEach.call(nodes, function (el) {
      var name = el.getAttribute('data-icon');
      if (!ICONS[name]) return;
      el.innerHTML = icon(name);
      el.setAttribute('data-icon-ready', '1');
      el.setAttribute('aria-hidden', 'true');
    });
  }

  var revealObserver = null;
  var prefersReducedMotion = false;

  function showReveal(el) {
    el.classList.add('is-visible');
  }

  function observeReveals(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-reveal]:not(.is-visible)');
    if (!nodes.length) return;

    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      Array.prototype.forEach.call(nodes, showReveal);
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              showReveal(entry.target);
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
      );
    }

    Array.prototype.forEach.call(nodes, function (el) {
      revealObserver.observe(el);
    });
  }

  function refreshReveals(root) {
    observeReveals(root);
  }

  function initImageFallback() {
    document.addEventListener(
      'error',
      function (event) {
        var el = event.target;
        if (!el || el.tagName !== 'IMG') return;
        if (el.getAttribute('data-fallback') === 'off') return;
        if (el.getAttribute('data-fallback-applied') === '1') return;
        if (
          el.classList.contains('hero__bg') ||
          el.classList.contains('cta-panel__bg') ||
          el.classList.contains('catalog-hero__mark') ||
          el.classList.contains('auth__bg')
        ) {
          return;
        }
        el.setAttribute('data-fallback-applied', '1');
        el.src = placeholderUrl();
      },
      true
    );
  }

  function init() {
    hydrateIcons(document);
    observeReveals(document);
    var years = document.querySelectorAll('[data-year]');
    var year = String(new Date().getFullYear());
    Array.prototype.forEach.call(years, function (el) {
      el.textContent = year;
    });
  }

  try {
    prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (err) {
    prefersReducedMotion = false;
  }

  initImageFallback();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.TLUI = {
    ICONS: ICONS,
    icon: icon,
    escapeHTML: escapeHTML,
    base: base,
    placeholderUrl: placeholderUrl,
    formatRupiah: formatRupiah,
    formatDate: formatDate,
    formatBytes: formatBytes,
    toast: toast,
    copyText: copyText,
    hydrateIcons: hydrateIcons,
    refreshReveals: refreshReveals
  };
})();
