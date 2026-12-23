/* ==========================================================================
   THREE LEGEND — Admin dashboard
   Local UI barrier (passphrase hash), product CRUD on localStorage,
   JSON import/export, image compression, and storage recovery helpers.
   ========================================================================== */

(function () {
  'use strict';

  var Store = window.TLStore;
  var UI = window.TLUI;

  var STATUS = Store.STATUS;
  var STATUS_ORDER = Store.STATUS_ORDER;
  var LIMITS = Store.LIMITS;
  var KEYS = Store.KEYS;

  var AUTH_SCHEMA = 1;
  var PBKDF2_ITERATIONS = 150000;
  var FALLBACK_ROUNDS = 4000;
  var MAX_ATTEMPTS = 5;
  var LOCK_MS = 30000;
  var IMAGE_MAX_DIM = 800;
  var IMAGE_QUALITIES = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46];
  var BACKUP_PREFIX = KEYS.products + '_backup_';

  var PANEL_META = {
    products: { eyebrow: 'Katalog P2W', heading: 'Kelola Produk' },
    transfer: { eyebrow: 'Penyimpanan Lokal', heading: 'Impor & Ekspor Data' },
    guide: { eyebrow: 'Bantuan', heading: 'Panduan Dashboard' }
  };

  var STATUS_HELP = {
    active: 'Tayang di katalog publik dan dapat dipesan.',
    limited: 'Tayang dengan label Langka dan dapat dipesan.',
    soldout: 'Tayang dengan label Habis, tetapi tombol pesan dinonaktifkan.',
    draft: 'Disembunyikan dari katalog publik. Hanya terlihat di dashboard ini.'
  };

  var STATUS_OPTION_LABEL = {
    active: 'Tersedia — tayang & bisa dipesan',
    limited: 'Langka — tayang & bisa dipesan',
    soldout: 'Habis — tayang, tidak bisa dipesan',
    draft: 'Draft — disembunyikan dari publik'
  };

  var SOURCE_LABEL = {
    url: 'URL eksternal',
    upload: 'Unggahan lokal (base64)',
    asset: 'Asset bawaan situs',
    none: 'Tanpa gambar',
    invalid: 'Tidak valid'
  };

  var state = {
    products: [],
    storageAvailable: true,
    loadStatus: 'ok',
    backupKey: null,
    dismissed: {}
  };

  var ui = {
    search: '',
    status: '',
    category: '',
    panel: 'products'
  };

  var els = {};
  var editingId = null;
  var formDirty = false;
  var formImage = { value: '', source: 'none' };
  var imageTab = 'url';
  var uploadState = null;
  var uploadBusy = false;
  var importState = null;
  var authFingerprint = null;
  var loginAttempts = 0;
  var lockUntil = 0;
  var lockTimer = null;
  var confirmState = null;
  var drawerOpen = false;

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return UI.escapeHTML(value);
  }

  function icon(name) {
    return UI.icon(name);
  }

  function normalizeSpaces(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function findIndex(id) {
    for (var i = 0; i < state.products.length; i += 1) {
      if (state.products[i].id === id) return i;
    }
    return -1;
  }

  function findProduct(id) {
    var idx = findIndex(id);
    return idx === -1 ? null : state.products[idx];
  }

  function generateId() {
    return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function dialogIsOpen(dlg) {
    return !!(dlg && (dlg.open || dlg.hasAttribute('open')));
  }

  function openDialog(dlg) {
    if (!dlg) return;
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function closeDialog(dlg) {
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  }

  function focusLater(el, delay) {
    window.setTimeout(function () {
      try {
        if (el && el.focus) el.focus();
      } catch (err) {
        /* ignore */
      }
    }, delay || 60);
  }

  function setBusy(button, busy, busyLabel) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>' + esc(busyLabel || 'Memproses…') + '</span>';
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function setFormAlert(el, message, title) {
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.innerHTML = (title ? '<strong>' + esc(title) + '</strong>' : '') + esc(message);
    el.hidden = false;
  }

  /* ------------------------------------------------------------------------
     Auth: salted passphrase hash (PBKDF2-SHA256 with local fallback)
     ------------------------------------------------------------------------ */

  function hasSubtle() {
    return !!(window.crypto && window.crypto.subtle && window.TextEncoder && window.crypto.getRandomValues);
  }

  function randomBytes(length) {
    var bytes = new Uint8Array(length);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytes;
  }

  function bytesToB64(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
    return window.btoa(out);
  }

  function b64ToBytes(b64) {
    var bin = window.atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function derivePbkdf2(passphrase, saltBytes, iterations) {
    var enc = new TextEncoder();
    return window.crypto.subtle
      .importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveBits'])
      .then(function (key) {
        return window.crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: 'SHA-256' },
          key,
          256
        );
      })
      .then(function (bits) {
        return bytesToB64(new Uint8Array(bits));
      });
  }

  function fallbackHash(passphrase, saltB64, rounds) {
    var seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
    var out = '';
    for (var s = 0; s < seeds.length; s += 1) {
      var h = seeds[s] >>> 0;
      var input = saltB64 + '|' + s + '|' + passphrase;
      for (var r = 0; r < rounds; r += 1) {
        for (var i = 0; i < input.length; i += 1) {
          h ^= input.charCodeAt(i);
          h = Math.imul(h, 16777619) >>> 0;
        }
        h = (h ^ (h >>> 13)) >>> 0;
        h = Math.imul(h, 0x5bd1e995) >>> 0;
      }
      out += ('00000000' + h.toString(16)).slice(-8);
    }
    return out;
  }

  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (a.length !== b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function createAuthRecord(passphrase, hint) {
    var salt = randomBytes(16);
    var saltB64 = bytesToB64(salt);
    var hintClean = normalizeSpaces(hint).slice(0, 80);
    var base = {
      v: AUTH_SCHEMA,
      salt: saltB64,
      hint: hintClean,
      createdAt: new Date().toISOString()
    };

    if (!hasSubtle()) {
      return Promise.resolve(
        Object.assign(base, {
          algo: 'fallback-fnv',
          rounds: FALLBACK_ROUNDS,
          hash: fallbackHash(passphrase, saltB64, FALLBACK_ROUNDS)
        })
      );
    }

    return derivePbkdf2(passphrase, salt, PBKDF2_ITERATIONS)
      .then(function (hash) {
        return Object.assign(base, { algo: 'pbkdf2-sha256', iterations: PBKDF2_ITERATIONS, hash: hash });
      })
      .catch(function () {
        return Object.assign(base, {
          algo: 'fallback-fnv',
          rounds: FALLBACK_ROUNDS,
          hash: fallbackHash(passphrase, saltB64, FALLBACK_ROUNDS)
        });
      });
  }

  function verifyPassphrase(passphrase, record) {
    if (!record) return Promise.resolve(false);
    try {
      if (record.algo === 'pbkdf2-sha256') {
        if (!hasSubtle()) return Promise.resolve(false);
        var salt = b64ToBytes(record.salt);
        return derivePbkdf2(passphrase, salt, record.iterations)
          .then(function (hash) {
            return safeEqual(hash, record.hash);
          })
          .catch(function () {
            return false;
          });
      }
      if (record.algo === 'fallback-fnv') {
        return Promise.resolve(safeEqual(fallbackHash(passphrase, record.salt, record.rounds), record.hash));
      }
    } catch (err) {
      return Promise.resolve(false);
    }
    return Promise.resolve(false);
  }

  function isValidAuthRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
    if (typeof record.salt !== 'string' || !record.salt || typeof record.hash !== 'string' || !record.hash) return false;
    if (record.algo === 'pbkdf2-sha256') return typeof record.iterations === 'number' && record.iterations >= 1000;
    if (record.algo === 'fallback-fnv') return typeof record.rounds === 'number' && record.rounds >= 100;
    return false;
  }

  function readAuth() {
    var raw;
    try {
      raw = window.localStorage.getItem(KEYS.auth);
    } catch (err) {
      return { state: 'unavailable', record: null };
    }
    if (!raw) return { state: 'none', record: null };
    try {
      var parsed = JSON.parse(raw);
      if (isValidAuthRecord(parsed)) return { state: 'ok', record: parsed };
    } catch (err) {
      /* corrupt */
    }
    return { state: 'corrupt', record: null };
  }

  function fingerprintOf(record) {
    return record ? [record.algo, record.salt, record.hash].join(':') : '';
  }

  function readSession() {
    try {
      var raw = window.sessionStorage.getItem(KEYS.session);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      return obj && typeof obj.fp === 'string' ? obj : null;
    } catch (err) {
      return null;
    }
  }

  function writeSession(record) {
    try {
      window.sessionStorage.setItem(KEYS.session, JSON.stringify({ fp: fingerprintOf(record), at: Date.now() }));
    } catch (err) {
      /* sessionStorage optional */
    }
  }

  function clearSession() {
    try {
      window.sessionStorage.removeItem(KEYS.session);
    } catch (err) {
      /* ignore */
    }
  }

  function resetPasswordToggles() {
    var buttons = els.authCard.querySelectorAll('.input-affix__btn');
    Array.prototype.forEach.call(buttons, function (btn) {
      var input = $(btn.getAttribute('data-toggle-password'));
      if (input) input.type = 'password';
      btn.innerHTML = icon('eye');
      btn.setAttribute('aria-label', 'Tampilkan passphrase');
    });
  }

  function setFieldError(errorEl, message) {
    if (!errorEl) return;
    errorEl.textContent = message || '';
    var field = errorEl.closest ? errorEl.closest('.field') : null;
    if (field) field.classList.toggle('has-error', !!message);
    var input = field ? field.querySelector('.input') : null;
    if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function setAuthNotice(message, tone) {
    if (!els.authNotice) return;
    if (!message) {
      els.authNotice.hidden = true;
      els.authNotice.textContent = '';
      return;
    }
    els.authNotice.className = 'form-alert ' + (tone === 'danger' ? 'form-alert--danger' : 'form-alert--warning');
    els.authNotice.textContent = message;
    els.authNotice.hidden = false;
  }

  function showAuthStorageAlert() {
    els.authStorageAlert.textContent =
      'Penyimpanan lokal (localStorage) tidak tersedia di browser ini. Dashboard admin memerlukan localStorage untuk menyimpan passphrase dan produk. Aktifkan penyimpanan situs atau keluar dari mode privat, lalu muat ulang halaman.';
    els.authStorageAlert.hidden = false;
  }

  function shakeAuthCard() {
    els.authCard.classList.remove('is-shaking');
    void els.authCard.offsetWidth;
    els.authCard.classList.add('is-shaking');
    window.setTimeout(function () {
      els.authCard.classList.remove('is-shaking');
    }, 420);
  }

  function showAuthView() {
    els.boot.hidden = true;
    els.adminApp.hidden = true;
    els.authScreen.hidden = false;
    closeDrawer();
    clearLockState();

    setBusy(els.setupSubmit, false);
    setBusy(els.loginSubmit, false);

    if (!Store.isStorageAvailable()) {
      showAuthStorageAlert();
      els.setupForm.hidden = true;
      els.loginForm.hidden = true;
      return;
    }
    els.authStorageAlert.hidden = true;

    var auth = readAuth();
    if (auth.state === 'corrupt') {
      try {
        window.localStorage.removeItem(KEYS.auth);
      } catch (err) {
        /* ignore */
      }
      clearSession();
      auth = { state: 'none', record: null };
      setAuthNotice(
        'Data kunci admin di localStorage tidak bisa dibaca, jadi kunci lama dihapus. Buat passphrase baru untuk melanjutkan.',
        'warning'
      );
    } else {
      setAuthNotice('', null);
    }

    els.setupForm.reset();
    els.loginForm.reset();
    resetPasswordToggles();
    setFieldError(els.setupPassError, '');
    setFieldError(els.setupConfirmError, '');
    setFieldError(els.loginPassError, '');
    setFormAlert(els.setupError, '');

    if (auth.record) {
      els.setupForm.hidden = true;
      els.loginForm.hidden = false;
      var hint = typeof auth.record.hint === 'string' ? auth.record.hint.trim() : '';
      if (hint) {
        els.loginHint.textContent = 'Petunjuk passphrase (tersimpan lokal di browser ini): ' + hint;
        els.loginHint.hidden = false;
      } else {
        els.loginHint.textContent = '';
        els.loginHint.hidden = true;
      }
      focusLater(els.loginPass);
    } else {
      els.loginForm.hidden = true;
      els.setupForm.hidden = false;
      focusLater(els.setupPass);
    }
  }

  function handleSetupSubmit(event) {
    event.preventDefault();
    if (els.setupSubmit.dataset.originalHtml) return;

    setFieldError(els.setupPassError, '');
    setFieldError(els.setupConfirmError, '');
    setFormAlert(els.setupError, '');

    var pass = els.setupPass.value;
    var confirm = els.setupConfirm.value;
    var firstBad = null;

    if (pass.trim().length < 8) {
      setFieldError(els.setupPassError, 'Passphrase minimal 8 karakter.');
      firstBad = els.setupPass;
    } else if (pass !== confirm) {
      setFieldError(els.setupConfirmError, 'Konfirmasi passphrase tidak cocok.');
      firstBad = els.setupConfirm;
    }

    if (firstBad) {
      firstBad.focus();
      return;
    }

    if (!Store.isStorageAvailable()) {
      showAuthStorageAlert();
      return;
    }

    setBusy(els.setupSubmit, true, 'Menyimpan…');
    createAuthRecord(pass, els.setupHint.value)
      .then(function (record) {
        try {
          window.localStorage.setItem(KEYS.auth, JSON.stringify(record));
        } catch (err) {
          throw new Error('Gagal menyimpan kunci admin ke localStorage. Penyimpanan mungkin penuh atau diblokir.');
        }
        writeSession(record);
        els.setupForm.reset();
        setBusy(els.setupSubmit, false);
        UI.toast('Passphrase admin tersimpan di browser ini.', 'success');
        enterApp(record);
      })
      .catch(function (err) {
        setBusy(els.setupSubmit, false);
        setFormAlert(els.setupError, err && err.message ? err.message : 'Terjadi kesalahan saat membuat passphrase. Coba lagi.');
      });
  }

  function clearLockState() {
    if (lockTimer) {
      window.clearInterval(lockTimer);
      lockTimer = null;
    }
    lockUntil = 0;
    loginAttempts = 0;
  }

  function updateLockMessage() {
    var remaining = Math.ceil((lockUntil - Date.now()) / 1000);
    if (remaining <= 0) {
      lockUntil = 0;
      return false;
    }
    setFieldError(els.loginPassError, 'Terlalu banyak percobaan. Coba lagi dalam ' + remaining + ' detik.');
    return true;
  }

  function startLockCountdown() {
    if (lockTimer) window.clearInterval(lockTimer);
    els.loginSubmit.disabled = true;
    updateLockMessage();
    lockTimer = window.setInterval(function () {
      if (!updateLockMessage()) {
        window.clearInterval(lockTimer);
        lockTimer = null;
        els.loginSubmit.disabled = false;
        setFieldError(els.loginPassError, '');
      }
    }, 250);
  }

  function handleLoginSubmit(event) {
    event.preventDefault();
    if (els.loginSubmit.dataset.originalHtml) return;

    if (lockUntil > Date.now()) {
      updateLockMessage();
      return;
    }

    var auth = readAuth();
    if (!auth.record) {
      showAuthView();
      return;
    }

    var pass = els.loginPass.value;
    if (!pass) {
      setFieldError(els.loginPassError, 'Masukkan passphrase terlebih dahulu.');
      els.loginPass.focus();
      return;
    }

    setFieldError(els.loginPassError, '');
    setBusy(els.loginSubmit, true, 'Memeriksa…');

    verifyPassphrase(pass, auth.record)
      .then(function (ok) {
        setBusy(els.loginSubmit, false);
        if (ok) {
          clearLockState();
          writeSession(auth.record);
          els.loginPass.value = '';
          UI.toast('Selamat datang kembali, Admin.', 'success');
          enterApp(auth.record);
          return;
        }
        loginAttempts += 1;
        els.loginPass.value = '';
        els.loginPass.focus();
        shakeAuthCard();
        if (loginAttempts >= MAX_ATTEMPTS) {
          loginAttempts = 0;
          lockUntil = Date.now() + LOCK_MS;
          startLockCountdown();
        } else {
          setFieldError(
            els.loginPassError,
            'Passphrase salah. Sisa percobaan sebelum jeda: ' + (MAX_ATTEMPTS - loginAttempts) + '.'
          );
        }
      })
      .catch(function () {
        setBusy(els.loginSubmit, false);
        setFieldError(els.loginPassError, 'Gagal memeriksa passphrase di browser ini. Coba lagi.');
      });
  }

  function handleForgot() {
    askConfirm({
      title: 'Reset kunci admin lokal?',
      text:
        'Passphrase lama akan dihapus dari browser ini sehingga kamu bisa membuat passphrase baru. Siapa pun yang memegang browser ini juga dapat melakukannya — kunci ini hanya penghalang antarmuka, bukan keamanan sungguhan.',
      confirmLabel: 'Reset Kunci',
      cancelLabel: 'Batal',
      tone: 'danger',
      icon: 'key'
    }).then(function (ok) {
      if (!ok) return;
      try {
        window.localStorage.removeItem(KEYS.auth);
      } catch (err) {
        /* ignore */
      }
      clearSession();
      authFingerprint = null;
      UI.toast('Kunci admin direset. Buat passphrase baru.', 'info');
      showAuthView();
      setAuthNotice('Kunci lama sudah dihapus. Buat passphrase baru untuk membuka dashboard.', 'warning');
    });
  }

  function logout(showMessage) {
    clearSession();
    clearLockState();
    authFingerprint = null;
    if (dialogIsOpen(els.productDialog)) {
      formDirty = false;
      closeDialog(els.productDialog);
    }
    if (dialogIsOpen(els.previewDialog)) closeDialog(els.previewDialog);
    clearImportState();
    showAuthView();
    if (showMessage !== false) UI.toast('Kamu telah keluar dari dashboard.', 'info');
  }

  function enterApp(record) {
    authFingerprint = fingerprintOf(record);
    els.boot.hidden = true;
    els.authScreen.hidden = true;
    els.adminApp.hidden = false;
    loadState(false);
    renderAll();
    var hash = (window.location.hash || '').replace('#', '');
    activatePanel(PANEL_META[hash] ? hash : 'products', { keepDrawer: true });
    closeDrawer();
  }

  /* ------------------------------------------------------------------------
     Confirm dialog (promise-based)
     ------------------------------------------------------------------------ */

  function askConfirm(opts) {
    return new Promise(function (resolve) {
      if (confirmState) {
        var previous = confirmState.resolve;
        confirmState = null;
        previous(false);
      }
      confirmState = { resolve: resolve };
      var tone = opts.tone || 'danger';
      els.confirmDialog.setAttribute('data-tone', tone);
      els.confirmIcon.innerHTML = icon(opts.icon || (tone === 'danger' ? 'alert' : 'info'));
      els.confirmTitle.textContent = opts.title || 'Konfirmasi';
      els.confirmText.textContent = opts.text || '';
      els.confirmOk.textContent = opts.confirmLabel || 'Lanjutkan';
      els.confirmOk.className = 'btn ' + (tone === 'danger' ? 'btn--danger' : 'btn--primary');
      els.confirmCancel.textContent = opts.cancelLabel || 'Batal';
      openDialog(els.confirmDialog);
      focusLater(els.confirmOk, 50);
    });
  }

  function settleConfirm(ok) {
    if (!confirmState) {
      closeDialog(els.confirmDialog);
      return;
    }
    var resolve = confirmState.resolve;
    confirmState = null;
    closeDialog(els.confirmDialog);
    resolve(!!ok);
  }

  /* ------------------------------------------------------------------------
     State loading & rendering
     ------------------------------------------------------------------------ */

  function ensureWritable() {
    if (!state.storageAvailable) {
      UI.toast('Penyimpanan lokal tidak tersedia. Dashboard berjalan dalam mode baca-saja.', 'danger');
      return false;
    }
    return true;
  }

  function loadState(silent) {
    var result = Store.loadProducts();
    state.products = result.products;
    state.storageAvailable = result.storageAvailable;
    state.loadStatus = result.status;
    state.backupKey = result.backupKey || null;
    if (!silent) {
      if (result.status === 'recovered') {
        UI.toast('Data katalog lokal rusak dan telah dicadangkan. Katalog dikembalikan ke produk bawaan.', 'danger');
      } else if (result.status === 'unavailable') {
        UI.toast('localStorage tidak tersedia. Dashboard berjalan dalam mode baca-saja.', 'danger');
      }
    }
    return result;
  }

  function commitProducts(saved) {
    state.products = saved;
    state.storageAvailable = true;
    state.loadStatus = 'ok';
    renderAll();
  }

  function renderStats() {
    var counts = { total: state.products.length, active: 0, limited: 0, soldout: 0, draft: 0 };
    state.products.forEach(function (product) {
      if (Object.prototype.hasOwnProperty.call(counts, product.status) && product.status !== 'total') counts[product.status] += 1;
    });
    els.statTotal.textContent = String(counts.total);
    els.statActive.textContent = String(counts.active);
    els.statLimited.textContent = String(counts.limited);
    els.statSoldout.textContent = String(counts.soldout);
    els.statDraft.textContent = String(counts.draft);
    els.navCount.textContent = String(counts.total);
    els.exportCount.textContent = counts.total + ' produk';
  }

  function renderFilterOptions() {
    var seen = Object.create(null);
    var cats = [];
    state.products.forEach(function (product) {
      if (!seen[product.category]) {
        seen[product.category] = true;
        cats.push(product.category);
      }
    });
    cats.sort(function (a, b) {
      return a.localeCompare(b, 'id', { sensitivity: 'base' });
    });
    if (ui.category && !seen[ui.category]) ui.category = '';

    els.categoryFilter.innerHTML =
      '<option value="">Semua kategori</option>' +
      cats
        .map(function (cat) {
          return '<option value="' + esc(cat) + '">' + esc(cat) + '</option>';
        })
        .join('');
    els.categoryFilter.value = ui.category;

    els.categoryDatalist.innerHTML = cats
      .map(function (cat) {
        return '<option value="' + esc(cat) + '"></option>';
      })
      .join('');
  }

  function filteredProducts() {
    var q = ui.search.trim().toLowerCase();
    return state.products.filter(function (product) {
      if (ui.status && product.status !== ui.status) return false;
      if (ui.category && product.category !== ui.category) return false;
      if (!q) return true;
      return (product.name + ' ' + product.category + ' ' + product.description + ' ' + product.id).toLowerCase().indexOf(q) !== -1;
    });
  }

  function badgeMarkup(statusKey) {
    var meta = STATUS[statusKey];
    if (!meta) return '';
    return '<span class="badge badge--' + meta.tone + '">' + esc(meta.label) + '</span>';
  }

  function emptyStateMarkup(iconName, title, text, actionHtml) {
    return (
      '<div class="empty-state">' +
      '<span class="empty-state__icon">' + icon(iconName) + '</span>' +
      '<h3 class="empty-state__title">' + esc(title) + '</h3>' +
      '<p class="empty-state__text">' + esc(text) + '</p>' +
      (actionHtml || '') +
      '</div>'
    );
  }

  function rowMarkup(product) {
    var meta = STATUS[product.status];
    var disabledAttr = state.storageAvailable ? '' : ' disabled';
    var statusOptions = STATUS_ORDER.map(function (key) {
      return '<option value="' + key + '"' + (key === product.status ? ' selected' : '') + '>' + esc(STATUS[key].label) + '</option>';
    }).join('');
    var image = Store.imageUrl(product);
    var name = esc(product.name);
    var id = esc(product.id);

    return (
      '<tr data-id="' + id + '">' +
      '<td class="cell-product" data-label="Produk">' +
      '<div class="table-product">' +
      '<img class="table-product__img" src="' + esc(image) + '" alt="" width="52" height="52" loading="lazy" decoding="async">' +
      '<div class="table-product__text">' +
      '<span class="table-product__name">' + name + '</span>' +
      '<code class="table-product__code">' + id + '</code>' +
      '</div>' +
      '</div>' +
      '</td>' +
      '<td data-label="Kategori"><span class="badge badge--plain badge--violet">' + esc(product.category) + '</span></td>' +
      '<td data-label="Harga"><span class="table-price">' + esc(UI.formatRupiah(product.price)) + '</span></td>' +
      '<td data-label="Status">' +
      '<div class="status-select status-select--' + meta.tone + '">' +
      '<select class="status-field" data-action="quick-status" aria-label="Ubah status ' + name + '"' + disabledAttr + '>' + statusOptions + '</select>' +
      icon('chevron-down') +
      '</div>' +
      '</td>' +
      '<td data-label="Diperbarui"><span class="table-date">' + esc(UI.formatDate(product.updatedAt, true)) + '</span></td>' +
      '<td class="cell-actions" data-label="Aksi">' +
      '<div class="table-actions">' +
      '<button class="icon-btn" type="button" data-action="preview" data-id="' + id + '" title="Pratinjau produk" aria-label="Pratinjau ' + name + '">' + icon('eye') + '</button>' +
      '<button class="icon-btn" type="button" data-action="edit" data-id="' + id + '" title="Edit produk" aria-label="Edit ' + name + '"' + disabledAttr + '>' + icon('edit') + '</button>' +
      '<button class="icon-btn icon-btn--danger" type="button" data-action="delete" data-id="' + id + '" title="Hapus produk" aria-label="Hapus ' + name + '"' + disabledAttr + '>' + icon('trash') + '</button>' +
      '</div>' +
      '</td>' +
      '</tr>'
    );
  }

  function renderRows() {
    if (!els.rows) return;
    var list = filteredProducts();
    var total = state.products.length;
    var table = els.rows.closest('table');

    if (!list.length) {
      els.rows.innerHTML = '';
      if (table) table.style.display = 'none';
      els.empty.hidden = false;
      if (!total) {
        els.empty.innerHTML = emptyStateMarkup(
          'box',
          'Belum ada produk',
          'Katalog di browser ini masih kosong. Tambahkan produk pertama untuk mulai mengisi katalog P2W di browser ini.',
          state.storageAvailable
            ? '<button class="btn btn--primary" type="button" data-action="add-product">' + icon('plus') + 'Tambah Produk Pertama</button>'
            : ''
        );
      } else {
        els.empty.innerHTML = emptyStateMarkup(
          'search',
          'Tidak ada produk yang cocok',
          'Coba kata kunci lain atau reset filter status dan kategori untuk melihat seluruh produk.',
          '<button class="btn btn--ghost" type="button" data-action="reset-admin-filters">' + icon('refresh') + 'Reset Filter</button>'
        );
      }
      return;
    }

    els.empty.hidden = true;
    els.empty.innerHTML = '';
    if (table) table.style.display = '';
    els.rows.innerHTML = list.map(rowMarkup).join('');
  }

  function formatPercent(percent) {
    if (percent > 0 && percent < 0.1) return '<0,1%';
    return percent.toFixed(1).replace('.', ',') + '%';
  }

  function listBackups() {
    var items = [];
    try {
      for (var i = 0; i < window.localStorage.length; i += 1) {
        var key = window.localStorage.key(i);
        if (key && key.indexOf(BACKUP_PREFIX) === 0) {
          var raw = window.localStorage.getItem(key) || '';
          items.push({ key: key, bytes: raw.length });
        }
      }
    } catch (err) {
      return [];
    }
    items.sort(function (a, b) {
      return b.key.localeCompare(a.key);
    });
    return items;
  }

  function renderBackups() {
    if (!els.backupWrap) return;
    var items = listBackups();
    els.backupWrap.hidden = items.length === 0;
    els.backupList.innerHTML = items
      .map(function (item) {
        return (
          '<li class="backup-item">' +
          '<code class="backup-item__key">' + esc(item.key) + '</code>' +
          '<span class="backup-item__size">' + esc(UI.formatBytes(item.bytes)) + '</span>' +
          '<button class="icon-btn icon-btn--danger" type="button" data-action="delete-backup" data-key="' + esc(item.key) + '" title="Hapus cadangan" aria-label="Hapus cadangan ' + esc(item.key) + '">' + icon('trash') + '</button>' +
          '</li>'
        );
      })
      .join('');
  }

  function renderStorage() {
    var usage = Store.getUsage();
    var percent = Math.max(0, Math.min(100, usage.percent || 0));
    els.storageFill.style.width = (usage.used > 0 ? Math.max(percent, 1.5) : 0) + '%';
    els.storageBarWrap.setAttribute('aria-valuenow', String(Math.round(percent)));
    els.storageBarWrap.classList.toggle('is-high', percent >= 80);

    if (!usage.available) {
      els.storageText.textContent = 'localStorage tidak tersedia';
      els.storageNote.textContent = 'Browser ini tidak mengizinkan localStorage, sehingga katalog tidak dapat disimpan.';
    } else {
      els.storageText.textContent =
        UI.formatBytes(usage.used) + ' dari ± ' + UI.formatBytes(usage.total) + ' (' + formatPercent(percent) + ')';
      els.storageNote.textContent =
        'Perkiraan kasar 5 MB per origin berdasarkan ukuran JSON katalog; kapasitas sebenarnya berbeda di tiap browser.';
    }
    renderBackups();
  }

  function renderStorageAlerts() {
    var html = '';
    if (state.loadStatus === 'recovered' && !state.dismissed.recovered) {
      html +=
        '<div class="alert-banner" role="alert">' +
        '<span class="alert-banner__icon">' + icon('alert') + '</span>' +
        '<div class="alert-banner__body"><strong>Data katalog lokal rusak</strong>' +
        'Data di localStorage tidak bisa dibaca, jadi katalog dikembalikan ke produk bawaan.' +
        (state.backupKey ? ' Salinan mentahnya dicadangkan dengan kunci <code>' + esc(state.backupKey) + '</code>.' : '') +
        '</div>' +
        '<button class="alert-banner__close" type="button" data-action="dismiss-alert" data-alert="recovered" aria-label="Tutup peringatan">' + icon('close') + '</button>' +
        '</div>';
    }
    if (!state.storageAvailable) {
      html +=
        '<div class="alert-banner" role="alert">' +
        '<span class="alert-banner__icon">' + icon('alert') + '</span>' +
        '<div class="alert-banner__body"><strong>Mode baca-saja: localStorage tidak tersedia</strong>' +
        'Browser ini tidak mengizinkan penyimpanan lokal. Dashboard hanya menampilkan katalog bawaan; menambah, mengubah, menghapus, dan mengimpor produk dinonaktifkan.</div>' +
        '</div>';
    }
    els.storageAlert.innerHTML = html;
  }

  function applyReadOnlyState() {
    var readOnly = !state.storageAvailable;
    if (els.addProductBtn) els.addProductBtn.disabled = readOnly;
    if (els.importPickBtn) els.importPickBtn.disabled = readOnly;
    if (els.resetDefaultsBtn) els.resetDefaultsBtn.disabled = readOnly;
  }

  function renderAll() {
    renderFilterOptions();
    renderRows();
    renderStats();
    renderStorage();
    renderStorageAlerts();
    applyReadOnlyState();
  }

  function dismissAlert(kind) {
    if (!kind) return;
    state.dismissed[kind] = true;
    renderStorageAlerts();
  }

  /* ------------------------------------------------------------------------
     Product list actions
     ------------------------------------------------------------------------ */

  function resetAdminFilters() {
    ui.search = '';
    ui.status = '';
    ui.category = '';
    els.search.value = '';
    els.statusFilter.value = '';
    els.categoryFilter.value = '';
    renderRows();
  }

  function changeStatus(id, newStatus) {
    var idx = findIndex(id);
    if (idx === -1) {
      renderAll();
      return;
    }
    if (!STATUS[newStatus]) {
      renderRows();
      return;
    }
    if (!ensureWritable()) {
      renderRows();
      return;
    }
    var prev = state.products[idx];
    if (prev.status === newStatus) return;

    var list = state.products.slice();
    list[idx] = Object.assign({}, prev, { status: newStatus, updatedAt: new Date().toISOString() });
    try {
      var saved = Store.saveProducts(list);
      commitProducts(saved);
      UI.toast('Status "' + prev.name + '" diubah menjadi ' + STATUS[newStatus].label + '.', 'success');
    } catch (err) {
      UI.toast(err && err.message ? err.message : 'Gagal mengubah status produk.', 'danger');
      renderRows();
    }
  }

  function deleteProduct(id) {
    var idx = findIndex(id);
    if (idx === -1) return;
    var product = state.products[idx];

    askConfirm({
      title: 'Hapus produk ini?',
      text:
        '"' + product.name + '" (' + product.category + ' · ' + UI.formatRupiah(product.price) + ') akan dihapus permanen dari katalog di browser ini. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: 'Ya, Hapus Produk',
      tone: 'danger',
      icon: 'trash'
    }).then(function (ok) {
      if (!ok) return;
      if (!ensureWritable()) return;
      var list = state.products.filter(function (item) {
        return item.id !== id;
      });
      try {
        var saved = Store.saveProducts(list);
        commitProducts(saved);
        UI.toast('Produk "' + product.name + '" dihapus dari katalog.', 'success');
      } catch (err) {
        UI.toast(err && err.message ? err.message : 'Gagal menghapus produk.', 'danger');
      }
    });
  }

  function reloadFromStorage() {
    var result = loadState(false);
    state.dismissed = {};
    renderAll();
    if (result.status === 'ok') {
      UI.toast('Data dimuat ulang dari localStorage (' + state.products.length + ' produk).', 'info');
    } else if (result.status === 'seeded') {
      UI.toast('Katalog kosong dimuat ulang.', 'info');
    }
  }

  function confirmResetDefaults() {
    if (!ensureWritable()) return;
    var fallbackCount = Store.getDefaults().length;
    askConfirm({
      title: 'Kosongkan katalog?',
      text:
        'Seluruh produk di localStorage browser ini akan dihapus dan katalog dikembalikan ke kondisi kosong (' + fallbackCount + ' produk bawaan). Perubahan yang belum diekspor akan hilang.',
      confirmLabel: 'Kosongkan',
      tone: 'danger',
      icon: 'refresh'
    }).then(function (ok) {
      if (!ok) return;
      if (!ensureWritable()) return;
      try {
        var saved = Store.saveProducts(Store.getDefaults());
        ui.category = '';
        clearImportState();
        commitProducts(saved);
        UI.toast('Katalog dikembalikan ke ' + saved.length + ' produk bawaan.', 'success');
      } catch (err) {
        UI.toast(err && err.message ? err.message : 'Gagal mengosongkan katalog.', 'danger');
      }
    });
  }

  function deleteBackup(key) {
    if (!key || key.indexOf(BACKUP_PREFIX) !== 0) return;
    askConfirm({
      title: 'Hapus cadangan data rusak?',
      text: 'Cadangan "' + key + '" akan dihapus permanen dari localStorage browser ini.',
      confirmLabel: 'Hapus Cadangan',
      tone: 'danger',
      icon: 'trash'
    }).then(function (ok) {
      if (!ok) return;
      try {
        window.localStorage.removeItem(key);
      } catch (err) {
        UI.toast('Gagal menghapus cadangan dari localStorage.', 'danger');
        return;
      }
      renderStorage();
      UI.toast('Cadangan dihapus dari localStorage.', 'success');
    });
  }

  /* ------------------------------------------------------------------------
     Product preview dialog
     ------------------------------------------------------------------------ */

  function metaItem(label, value) {
    return '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  }

  function openPreview(id) {
    var product = findProduct(id);
    if (!product) {
      renderAll();
      UI.toast('Produk tidak ditemukan. Katalog mungkin telah berubah.', 'danger');
      return;
    }
    var meta = STATUS[product.status];
    var image = Store.imageUrl(product);
    var visibility = meta.publicVisible ? 'Tampil di katalog publik' : 'Disembunyikan (draft)';
    var orderable = meta.orderable ? 'Bisa dipesan (salin ringkasan)' : 'Tidak bisa dipesan';
    var sourceLabel = SOURCE_LABEL[product.imageSource] || 'Tidak diketahui';
    var note;
    if (product.status === 'draft') {
      note = 'Produk berstatus Draft: tidak muncul di katalog publik pada browser ini sampai statusnya diubah.';
    } else if (product.status === 'soldout') {
      note = 'Produk tampil di katalog dengan status Habis. Pengunjung tetap bisa melihat detail, tetapi tombol salin ringkasan pesanan dinonaktifkan.';
    } else {
      note = 'Produk tampil di katalog publik pada browser ini dan bisa dipesan melalui salin ringkasan pesanan.';
    }

    els.previewPanel.innerHTML =
      '<div class="preview-modal__media"><img src="' + esc(image) + '" alt="' + esc(product.name) + '" width="760" height="760" decoding="async"></div>' +
      '<button class="preview-modal__close" type="button" data-preview-close aria-label="Tutup pratinjau produk">' + icon('close') + '</button>' +
      '<div class="preview-modal__content">' +
      '<div class="preview-modal__badges">' +
      badgeMarkup(product.status) +
      '<span class="badge badge--plain badge--violet">' + esc(product.category) + '</span>' +
      '</div>' +
      '<h2 class="preview-modal__title" id="previewDialogTitle">' + esc(product.name) + '</h2>' +
      '<div class="preview-modal__price"><span class="preview-modal__price-label">Harga</span><span class="preview-modal__price-value">' + esc(UI.formatRupiah(product.price)) + '</span></div>' +
      '<p class="preview-modal__desc">' + esc(product.description) + '</p>' +
      '<dl class="preview-modal__meta">' +
      metaItem('Kode Produk', product.id) +
      metaItem('Kategori', product.category) +
      metaItem('Status', meta.label) +
      metaItem('Visibilitas', visibility) +
      metaItem('Pesanan', orderable) +
      metaItem('Sumber Gambar', sourceLabel) +
      metaItem('Dibuat', UI.formatDate(product.createdAt, true)) +
      metaItem('Diperbarui', UI.formatDate(product.updatedAt, true)) +
      '</dl>' +
      '<div class="preview-modal__note">' + icon('info') + '<span>' + esc(note) + '</span></div>' +
      '<div class="preview-modal__actions">' +
      '<button class="btn btn--primary" type="button" data-preview-edit="' + esc(product.id) + '"' + (state.storageAvailable ? '' : ' disabled') + '>' + icon('edit') + 'Edit Produk</button>' +
      '<button class="btn btn--ghost" type="button" data-preview-close>Tutup</button>' +
      '</div>' +
      '</div>';

    openDialog(els.previewDialog);
  }

  /* ------------------------------------------------------------------------
     Product form dialog
     ------------------------------------------------------------------------ */

  function populateStatusSelect() {
    els.pfStatus.innerHTML = STATUS_ORDER.map(function (key) {
      return '<option value="' + key + '">' + esc(STATUS_OPTION_LABEL[key] || STATUS[key].label) + '</option>';
    }).join('');
  }

  function clearProductErrors() {
    setFieldError(els.pfNameError, '');
    setFieldError(els.pfCategoryError, '');
    setFieldError(els.pfPriceError, '');
    setFieldError(els.pfDescriptionError, '');
    setFieldError(els.pfImageError, '');
  }

  function clearErrorForInput(target) {
    if (target === els.pfName) setFieldError(els.pfNameError, '');
    else if (target === els.pfCategory) setFieldError(els.pfCategoryError, '');
    else if (target === els.pfPrice) setFieldError(els.pfPriceError, '');
    else if (target === els.pfDescription) setFieldError(els.pfDescriptionError, '');
    else if (target === els.pfImageUrl) setFieldError(els.pfImageError, '');
  }

  function setImageTab(tab) {
    imageTab = tab === 'upload' ? 'upload' : 'url';
    Array.prototype.forEach.call(els.imgTabs, function (btn) {
      var active = btn.getAttribute('data-img-tab') === imageTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    els.imgPanelUrl.hidden = imageTab !== 'url';
    els.imgPanelUpload.hidden = imageTab !== 'upload';
  }

  function previewImageUrl() {
    if (!formImage.value || formImage.source === 'invalid') return Store.placeholderUrl();
    return Store.resolveAsset(formImage.value, null);
  }

  function describeUpload(info) {
    var outType = 'Gambar';
    if (/webp/i.test(info.type || '')) outType = 'WebP';
    else if (/png/i.test(info.type || '')) outType = 'PNG';
    else if (/jpe?g/i.test(info.type || '')) outType = 'JPEG';

    var out = '';
    if (info.name && info.name !== 'Gambar tersimpan') {
      out += info.name + (info.originalBytes ? ' (' + UI.formatBytes(info.originalBytes) + ')' : '') + ' → ';
    } else {
      out += 'Tersimpan di localStorage · ';
    }
    out += outType;
    if (info.width && info.height) out += ' ' + info.width + '×' + info.height;
    out += ' · ± ' + UI.formatBytes(info.bytes) + ' tersimpan';
    return out;
  }

  function renderImageUI() {
    if (uploadBusy) {
      els.uploadZone.classList.add('is-busy');
      els.uploadZoneTitle.textContent = 'Memproses gambar…';
      els.uploadZoneSub.textContent = 'Mengompres dan menyiapkan data untuk localStorage';
    } else {
      els.uploadZone.classList.remove('is-busy');
      els.uploadZoneTitle.textContent = uploadState && uploadState.name !== 'Gambar tersimpan' ? 'Pilih gambar lain' : 'Pilih gambar dari perangkat';
      els.uploadZoneSub.textContent = 'PNG, JPG, WebP, atau GIF · maks. 2 MB';
    }

    if (uploadState) {
      els.uploadResult.hidden = false;
      els.uploadThumb.src = uploadState.dataUrl;
      els.uploadName.textContent = uploadState.name || 'Gambar unggahan';
      els.uploadInfo.textContent = describeUpload(uploadState);
    } else {
      els.uploadResult.hidden = true;
      els.uploadThumb.removeAttribute('src');
      els.uploadName.textContent = '';
      els.uploadInfo.textContent = '';
    }

    var hasImage = !!formImage.value;
    els.imageCurrent.hidden = !hasImage;
    if (hasImage) {
      var invalid = formImage.source === 'invalid';
      els.imageCurrentBadge.textContent = SOURCE_LABEL[formImage.source] || 'Sumber tidak dikenali';
      els.imageCurrentBadge.className = 'badge badge--plain ' + (invalid ? 'badge--danger' : 'badge--muted');
    }
  }

  function syncFormUI() {
    var nameRaw = els.pfName.value;
    var categoryRaw = els.pfCategory.value;
    var descRaw = els.pfDescription.value;

    els.pfNameCount.textContent = nameRaw.length + '/' + LIMITS.nameMax;
    els.pfNameCount.classList.toggle('is-over', nameRaw.length > LIMITS.nameMax);
    els.pfCategoryCount.textContent = categoryRaw.length + '/' + LIMITS.catMax;
    els.pfCategoryCount.classList.toggle('is-over', categoryRaw.length > LIMITS.catMax);
    els.pfDescriptionCount.textContent = descRaw.length + '/' + LIMITS.descMax;
    els.pfDescriptionCount.classList.toggle('is-over', descRaw.length > LIMITS.descMax);

    var priceRaw = els.pfPrice.value.trim();
    var priceNum = null;
    if (!priceRaw) {
      els.pfPriceHint.textContent = 'Angka bulat tanpa titik. Isi 0 untuk Gratis.';
    } else if (/^\d+$/.test(priceRaw)) {
      priceNum = Number(priceRaw);
      els.pfPriceHint.textContent = 'Tampil sebagai ' + UI.formatRupiah(priceNum) + '.';
    } else {
      els.pfPriceHint.textContent = 'Hanya angka 0–9 yang diperbolehkan (tanpa titik/koma).';
    }

    var statusKey = els.pfStatus.value;
    var meta = STATUS[statusKey] || STATUS.active;
    els.pfStatusHint.textContent = STATUS_HELP[statusKey] || STATUS_HELP.active;

    var nameVal = normalizeSpaces(nameRaw) || 'Nama Produk';
    var catVal = normalizeSpaces(categoryRaw) || 'Kategori';
    var descVal = descRaw.replace(/\s+/g, ' ').trim() || 'Deskripsi singkat paket akan tampil di sini…';

    els.pvName.textContent = nameVal;
    els.pvCategory.textContent = catVal;
    els.pvDescription.textContent = descVal;
    els.pvPrice.textContent = priceNum === null ? 'Rp—' : UI.formatRupiah(priceNum);
    els.pvStatus.textContent = meta.label;
    els.pvStatus.className = 'badge badge--' + meta.tone + ' pv-card__status';
    els.pvCard.classList.toggle('pv-card--draft', statusKey === 'draft');
    els.pvCard.classList.toggle('pv-card--soldout', statusKey === 'soldout');
    els.pvVisibility.textContent = meta.publicVisible ? 'Tayang di katalog' : 'Tersembunyi (draft)';
    els.pvVisibility.setAttribute('data-hidden', meta.publicVisible ? 'false' : 'true');

    var resolved = previewImageUrl();
    if (els.pvImage.getAttribute('data-preview-src') !== resolved) {
      els.pvImage.setAttribute('data-preview-src', resolved);
      els.pvImage.setAttribute('data-fallback-applied', '0');
      els.pvImage.src = resolved;
    }
    els.pvImage.alt = 'Pratinjau ' + nameVal;
  }

  function applyUrlInput() {
    var raw = els.pfImageUrl.value.trim();
    uploadState = null;
    if (!raw) {
      formImage = { value: '', source: 'none' };
    } else {
      formImage = { value: raw, source: Store.classifyImage(raw) };
    }
    renderImageUI();
  }

  function openProductDialog(product) {
    if (!state.storageAvailable) {
      UI.toast('Penyimpanan lokal tidak tersedia. Dashboard berjalan dalam mode baca-saja.', 'danger');
      return;
    }

    editingId = product ? product.id : null;
    formDirty = false;
    uploadBusy = false;
    uploadState = null;
    formImage = { value: '', source: 'none' };

    els.productForm.reset();
    clearProductErrors();
    setFormAlert(els.productFormAlert, '');
    els.pfStatus.innerHTML = '';
    populateStatusSelect();
    populateCategoryDatalistOnly();
    setImageTab('url');

    if (product) {
      els.productDialogEyebrow.textContent = 'Edit Produk';
      els.productDialogTitle.textContent = 'Edit Produk';
      els.productSaveLabel.textContent = 'Simpan Perubahan';
      els.productDialogNote.textContent =
        'Terakhir diperbarui ' + UI.formatDate(product.updatedAt, true) + '. Perubahan disimpan di localStorage browser ini.';

      els.pfName.value = product.name;
      els.pfCategory.value = product.category;
      els.pfPrice.value = String(product.price);
      els.pfStatus.value = product.status;
      els.pfDescription.value = product.description;
      els.pfImageUrl.value = product.imageSource === 'url' ? product.image : '';

      if (product.imageSource === 'asset') {
        formImage = { value: product.image, source: 'asset' };
      } else if (product.imageSource === 'upload') {
        formImage = { value: product.image, source: 'upload' };
        uploadState = {
          dataUrl: product.image,
          name: 'Gambar tersimpan',
          originalBytes: null,
          width: null,
          height: null,
          type: 'image/webp',
          bytes: product.image.length
        };
      } else if (product.imageSource === 'url') {
        formImage = { value: product.image, source: 'url' };
      } else {
        formImage = { value: '', source: 'none' };
      }
    } else {
      els.productDialogEyebrow.textContent = 'Produk Baru';
      els.productDialogTitle.textContent = 'Tambah Produk';
      els.productSaveLabel.textContent = 'Simpan Produk';
      els.productDialogNote.textContent = 'Produk baru akan ditambahkan ke urutan teratas katalog.';
      els.pfStatus.value = 'active';
      els.pfImageUrl.value = '';
      formImage = { value: '', source: 'none' };
    }

    renderImageUI();
    syncFormUI();
    openDialog(els.productDialog);
    focusLater(els.pfName, 50);
  }

  function populateCategoryDatalistOnly() {
    var seen = Object.create(null);
    var cats = [];
    state.products.forEach(function (product) {
      if (!seen[product.category]) {
        seen[product.category] = true;
        cats.push(product.category);
      }
    });
    els.categoryDatalist.innerHTML = cats
      .map(function (cat) {
        return '<option value="' + esc(cat) + '"></option>';
      })
      .join('');
  }

  function requestProductDialogClose() {
    if (!dialogIsOpen(els.productDialog)) return;
    if (!formDirty) {
      closeDialog(els.productDialog);
      return;
    }
    askConfirm({
      title: 'Buang perubahan?',
      text: 'Perubahan pada form produk belum disimpan dan akan hilang jika kamu menutupnya.',
      confirmLabel: 'Buang Perubahan',
      cancelLabel: 'Lanjut Mengedit',
      tone: 'danger',
      icon: 'alert'
    }).then(function (ok) {
      if (ok) {
        formDirty = false;
        closeDialog(els.productDialog);
      }
    });
  }

  function validateProductForm() {
    var errors = {};

    var name = normalizeSpaces(els.pfName.value);
    if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) {
      errors.name = 'Nama produk harus ' + LIMITS.nameMin + '–' + LIMITS.nameMax + ' karakter.';
    }

    var category = normalizeSpaces(els.pfCategory.value);
    if (category.length < LIMITS.catMin || category.length > LIMITS.catMax) {
      errors.category = 'Kategori harus ' + LIMITS.catMin + '–' + LIMITS.catMax + ' karakter.';
    }

    var priceRaw = els.pfPrice.value.trim();
    var price = null;
    if (!priceRaw) {
      errors.price = 'Harga wajib diisi. Isi 0 untuk gratis.';
    } else if (!/^\d+$/.test(priceRaw)) {
      errors.price = 'Harga hanya boleh berisi angka bulat tanpa titik, koma, atau simbol.';
    } else {
      price = Number(priceRaw);
      if (!isFinite(price) || !Number.isInteger(price) || price > LIMITS.priceMax) {
        errors.price = 'Harga maksimal Rp' + LIMITS.priceMax.toLocaleString('id-ID') + '.';
      }
    }

    var status = els.pfStatus.value;
    if (!STATUS[status]) errors.status = 'Pilih status yang tersedia.';

    var description = els.pfDescription.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (description.length < LIMITS.descMin || description.length > LIMITS.descMax) {
      errors.description = 'Deskripsi harus ' + LIMITS.descMin + '–' + LIMITS.descMax + ' karakter.';
    }

    var urlInput = els.pfImageUrl.value.trim();
    if (urlInput) {
      formImage = { value: urlInput, source: Store.classifyImage(urlInput) };
    }
    var image = formImage.value.trim();
    var source = image ? Store.classifyImage(image) : 'none';
    if (source === 'invalid') {
      errors.image = 'Gambar harus berupa URL http(s) yang valid, atau hapus gambar untuk mengosongkannya.';
    } else if (source === 'upload' && image.length > LIMITS.uploadMaxChars) {
      errors.image = 'Gambar unggahan terlalu besar untuk disimpan di localStorage.';
    } else if (source === 'url' && image.length > LIMITS.imageUrlMax) {
      errors.image = 'URL gambar terlalu panjang (maksimal ' + LIMITS.imageUrlMax + ' karakter).';
    }

    if (Object.keys(errors).length) return { errors: errors, data: null };
    return {
      errors: {},
      data: {
        name: name,
        description: description,
        price: price,
        category: category,
        image: image,
        imageSource: source,
        status: status
      }
    };
  }

  function showProductErrors(errors) {
    setFieldError(els.pfNameError, errors.name || '');
    setFieldError(els.pfCategoryError, errors.category || '');
    setFieldError(els.pfPriceError, errors.price || '');
    setFieldError(els.pfDescriptionError, errors.description || '');
    setFieldError(els.pfImageError, errors.image || '');

    var order = ['name', 'category', 'price', 'description', 'image', 'status'];
    for (var i = 0; i < order.length; i += 1) {
      if (errors[order[i]]) {
        var focusMap = {
          name: els.pfName,
          category: els.pfCategory,
          price: els.pfPrice,
          description: els.pfDescription,
          image: els.pfImageUrl,
          status: els.pfStatus
        };
        try {
          focusMap[order[i]].focus();
        } catch (err) {
          /* ignore */
        }
        return;
      }
    }
  }

  function handleProductSubmit(event) {
    event.preventDefault();
    setFormAlert(els.productFormAlert, '');
    clearProductErrors();

    if (!Store.isStorageAvailable()) {
      state.storageAvailable = false;
      setFormAlert(els.productFormAlert, 'Penyimpanan lokal (localStorage) tidak tersedia di browser ini, jadi produk tidak dapat disimpan.');
      applyReadOnlyState();
      return;
    }

    var result = validateProductForm();
    if (!result.data) {
      showProductErrors(result.errors);
      setFormAlert(els.productFormAlert, 'Periksa kembali isian yang ditandai di bawah ini.');
      renderImageUI();
      syncFormUI();
      return;
    }

    if (editingId && findIndex(editingId) === -1) {
      formDirty = false;
      closeDialog(els.productDialog);
      renderAll();
      UI.toast('Produk ini sudah dihapus dari tab lain. Dialog ditutup.', 'danger');
      return;
    }

    var now = new Date().toISOString();
    var list = state.products.slice();
    var savedMessage;
    var payload = result.data;

    if (editingId) {
      var idx = findIndex(editingId);
      var existing = list[idx];
      list[idx] = {
        id: existing.id,
        name: payload.name,
        description: payload.description,
        price: payload.price,
        category: payload.category,
        image: payload.image,
        imageSource: payload.imageSource,
        status: payload.status,
        createdAt: existing.createdAt,
        updatedAt: now
      };
      savedMessage = 'Produk "' + payload.name + '" diperbarui.';
    } else {
      var newId = generateId();
      while (findProduct(newId) || list.some(function (p) { return p.id === newId; })) newId = generateId();
      if (list.length >= LIMITS.maxProducts) {
        setFormAlert(els.productFormAlert, 'Jumlah produk sudah mencapai batas maksimum ' + LIMITS.maxProducts + '. Hapus produk lain sebelum menambah produk baru.');
        return;
      }
      var created = {
        id: newId,
        name: payload.name,
        description: payload.description,
        price: payload.price,
        category: payload.category,
        image: payload.image,
        imageSource: payload.imageSource,
        status: payload.status,
        createdAt: now,
        updatedAt: now
      };
      list.unshift(created);
      savedMessage = 'Produk "' + payload.name + '" ditambahkan ke katalog.';
    }

    var saved;
    try {
      saved = Store.saveProducts(list);
    } catch (err) {
      setFormAlert(els.productFormAlert, err && err.message ? err.message : 'Gagal menyimpan produk ke localStorage.');
      UI.toast('Gagal menyimpan produk.', 'danger');
      return;
    }

    formDirty = false;
    commitProducts(saved);
    closeDialog(els.productDialog);
    UI.toast(savedMessage, 'success');
  }

  /* ------------------------------------------------------------------------
     Image upload & compression
     ------------------------------------------------------------------------ */

  function pickEncoded(canvas) {
    var limit = LIMITS.uploadMaxChars - 2000;
    var types = ['image/webp', 'image/jpeg', 'image/png'];
    for (var t = 0; t < types.length; t += 1) {
      var type = types[t];
      var qualities = type === 'image/png' ? [undefined] : IMAGE_QUALITIES;
      for (var q = 0; q < qualities.length; q += 1) {
        var url = '';
        try {
          url = qualities[q] === undefined ? canvas.toDataURL(type) : canvas.toDataURL(type, qualities[q]);
        } catch (err) {
          url = '';
        }
        if (!url || url.indexOf('data:' + type) !== 0) break;
        if (url.length <= limit) return { dataUrl: url, type: type };
      }
    }
    return null;
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var url;
      try {
        url = URL.createObjectURL(file);
      } catch (err) {
        reject(new Error('Browser tidak dapat membaca file ini.'));
        return;
      }

      var img = new Image();
      var done = false;
      function finish(fn, arg) {
        if (done) return;
        done = true;
        try {
          URL.revokeObjectURL(url);
        } catch (err) {
          /* ignore */
        }
        fn(arg);
      }

      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('Dimensi gambar tidak terbaca.');

          var scale = Math.min(1, IMAGE_MAX_DIM / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));

          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 2D tidak tersedia di browser ini.');

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, cw, ch);

          var picked = pickEncoded(canvas);
          if (!picked) {
            throw new Error('Gambar tetap terlalu besar setelah dikompresi (melebihi batas localStorage). Coba gambar lain atau gunakan URL gambar.');
          }
          finish(resolve, { dataUrl: picked.dataUrl, type: picked.type, width: cw, height: ch });
        } catch (err) {
          finish(reject, err);
        }
      };

      img.onerror = function () {
        finish(reject, new Error('File gambar tidak dapat dibaca. Pastikan file tidak rusak.'));
      };

      img.src = url;
    });
  }

  function handleFileSelected(input) {
    var file = input.files && input.files[0];
    input.value = '';
    if (!file || uploadBusy) return;

    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
      setFieldError(els.pfImageError, 'Format file tidak didukung. Gunakan PNG, JPG, WebP, atau GIF.');
      return;
    }
    if (file.size > LIMITS.uploadInputMaxBytes) {
      setFieldError(els.pfImageError, 'Ukuran file melebihi batas 2 MB (' + UI.formatBytes(file.size) + '). Kecilkan gambar terlebih dahulu.');
      return;
    }

    setFieldError(els.pfImageError, '');
    uploadBusy = true;
    renderImageUI();

    compressImage(file)
      .then(function (result) {
        uploadBusy = false;
        uploadState = {
          dataUrl: result.dataUrl,
          name: file.name,
          originalBytes: file.size,
          width: result.width,
          height: result.height,
          type: result.type,
          bytes: result.dataUrl.length
        };
        formImage = { value: result.dataUrl, source: 'upload' };
        els.pfImageUrl.value = '';
        formDirty = true;
        renderImageUI();
        syncFormUI();
        UI.toast(
          'Gambar dikompres ke ' + result.width + '×' + result.height + ' (± ' + UI.formatBytes(result.dataUrl.length) + ') dan siap disimpan.',
          'success'
        );
      })
      .catch(function (err) {
        uploadBusy = false;
        renderImageUI();
        setFieldError(els.pfImageError, err && err.message ? err.message : 'Gagal memproses gambar.');
      });
  }

  /* ------------------------------------------------------------------------
     Export / import
     ------------------------------------------------------------------------ */

  function exportCatalog() {
    try {
      var payload = Store.exportPayload(state.products);
      var json = JSON.stringify(payload, null, 2);
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var now = new Date();
      var stamp =
        now.getFullYear() +
        ('0' + (now.getMonth() + 1)).slice(-2) +
        ('0' + now.getDate()).slice(-2) +
        '-' +
        ('0' + now.getHours()).slice(-2) +
        ('0' + now.getMinutes()).slice(-2);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'three-legend-katalog-' + stamp + '.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 4000);
      UI.toast('File JSON katalog diunduh (' + state.products.length + ' produk).', 'success');
    } catch (err) {
      UI.toast('Gagal membuat file ekspor JSON.', 'danger');
    }
  }

  function copyCatalogJson() {
    var json = JSON.stringify(Store.exportPayload(state.products), null, 2);
    UI.copyText(json).then(function (ok) {
      if (ok) UI.toast('JSON katalog disalin ke clipboard.', 'success');
      else UI.toast('Gagal menyalin JSON. Gunakan tombol unduh file.', 'danger');
    });
  }

  function showImportError(title, messages) {
    var list = Array.isArray(messages) ? messages : [messages];
    var html = '<strong>' + esc(title) + '</strong>';
    if (list.length === 1) {
      html += esc(list[0]);
    } else {
      html +=
        '<ul>' +
        list
          .slice(0, 8)
          .map(function (message) {
            return '<li>' + esc(message) + '</li>';
          })
          .join('') +
        (list.length > 8 ? '<li>… dan ' + (list.length - 8) + ' kesalahan lainnya.</li>' : '') +
        '</ul>';
    }
    els.importError.innerHTML = html;
    els.importError.hidden = false;
  }

  function clearImportState() {
    importState = null;
    if (!els.importSummary) return;
    els.importSummary.hidden = true;
    els.importError.hidden = true;
    els.importError.innerHTML = '';
  }

  function getImportMode() {
    var checked = els.importModeInputs.length ? els.importModeInputs[0] : null;
    for (var i = 0; i < els.importModeInputs.length; i += 1) {
      if (els.importModeInputs[i].checked) {
        checked = els.importModeInputs[i];
        break;
      }
    }
    return checked && checked.value === 'replace' ? 'replace' : 'merge';
  }

  function sameContent(a, b) {
    return (
      a.name === b.name &&
      a.description === b.description &&
      a.price === b.price &&
      a.category === b.category &&
      a.image === b.image &&
      a.status === b.status
    );
  }

  function renderImportSummary() {
    if (!importState) return;
    var fileProducts = importState.products;
    var currentById = Object.create(null);
    state.products.forEach(function (product) {
      currentById[product.id] = product;
    });

    var newCount = 0;
    var updateCount = 0;
    var sameCount = 0;
    var fileIds = Object.create(null);
    fileProducts.forEach(function (product) {
      fileIds[product.id] = true;
      var existing = currentById[product.id];
      if (!existing) newCount += 1;
      else if (sameContent(existing, product)) sameCount += 1;
      else updateCount += 1;
    });

    var totalCurrent = state.products.length;
    var keepCount = state.products.filter(function (product) {
      return !fileIds[product.id];
    }).length;
    var mode = getImportMode();

    els.importFileName.textContent = importState.fileName;
    els.importFileMeta.textContent = fileProducts.length + ' produk di file · ' + UI.formatBytes(importState.fileSize);
    els.importTotal.textContent = String(fileProducts.length);
    els.importNew.textContent = String(newCount);
    els.importUpdate.textContent = String(updateCount);
    els.importSame.textContent = String(sameCount);

    if (mode === 'replace') {
      els.importEffect.innerHTML =
        'Mode <strong>ganti semua</strong>: katalog saat ini (' + totalCurrent + ' produk) diganti seluruhnya dengan ' + fileProducts.length +
        ' produk dari file.' +
        (keepCount ? ' ' + keepCount + ' produk lama yang tidak ada di file akan dihapus.' : '');
    } else {
      els.importEffect.innerHTML =
        'Mode <strong>gabung</strong>: ' + newCount + ' produk baru ditambahkan, ' + updateCount + ' diperbarui' +
        (sameCount ? ', ' + sameCount + ' tidak berubah' : '') + '. ' + keepCount +
        ' produk lama yang tidak ada di file tetap dipertahankan. Hasil akhir: ' + (totalCurrent + newCount) + ' produk.';
    }
  }

  function handleParsedImport(parsed, file) {
    var result = Store.validatePayload(parsed, { requireId: true });
    if (!result.ok) {
      showImportError('File tidak lolos validasi', result.errors);
      UI.toast('Impor dibatalkan: file tidak valid.', 'danger');
      return;
    }
    if (!result.products.length) {
      showImportError('Tidak ada produk', 'File valid, tetapi tidak berisi produk apa pun. Tambahkan minimal satu produk untuk diimpor.');
      return;
    }

    importState = {
      fileName: file.name || 'katalog.json',
      fileSize: file.size || 0,
      products: result.products
    };
    els.importError.hidden = true;
    els.importError.innerHTML = '';
    els.importSummary.hidden = false;
    renderImportSummary();
    try {
      els.importSummary.scrollIntoView({ block: 'nearest' });
    } catch (err) {
      /* ignore */
    }
  }

  function readImportFile(file) {
    clearImportState();
    if (!ensureWritable()) return;

    if (file.size > LIMITS.importFileMaxBytes) {
      showImportError('File terlalu besar', 'Ukuran file ' + UI.formatBytes(file.size) + ' melebihi batas 5 MB.');
      UI.toast('File impor terlalu besar (maks. 5 MB).', 'danger');
      return;
    }

    var reader = new FileReader();
    reader.onerror = function () {
      showImportError('Gagal membaca file', 'File tidak dapat dibaca oleh browser ini.');
    };
    reader.onload = function () {
      var text = String(reader.result || '');
      var parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        showImportError(
          'JSON tidak valid',
          'File bukan JSON yang valid. Pastikan file berasal dari fitur ekspor Three Legend atau berupa array produk.'
        );
        UI.toast('File JSON tidak valid.', 'danger');
        return;
      }
      handleParsedImport(parsed, file);
    };
    reader.readAsText(file);
  }

  function applyImport() {
    if (!importState) return;
    if (!ensureWritable()) return;

    var fileProducts = importState.products;
    var mode = getImportMode();
    var now = new Date().toISOString();
    var next;
    var added = 0;
    var updated = 0;
    var unchanged = 0;

    if (mode === 'replace') {
      next = fileProducts.map(function (product) {
        return Object.assign({}, product);
      });
    } else {
      next = state.products.slice();
      var indexById = Object.create(null);
      next.forEach(function (product, index) {
        indexById[product.id] = index;
      });
      fileProducts.forEach(function (fileProduct) {
        var at = indexById[fileProduct.id];
        if (at == null) {
          next.push(Object.assign({}, fileProduct));
          indexById[fileProduct.id] = next.length - 1;
          added += 1;
        } else {
          var existing = next[at];
          if (sameContent(existing, fileProduct)) {
            unchanged += 1;
          } else {
            next[at] = Object.assign({}, fileProduct, { createdAt: existing.createdAt, updatedAt: now });
            updated += 1;
          }
        }
      });
    }

    if (next.length > LIMITS.maxProducts) {
      showImportError(
        'Terlalu banyak produk',
        'Hasil impor berisi ' + next.length + ' produk, melebihi batas maksimum ' + LIMITS.maxProducts +
          '. Hapus sebagian produk terlebih dahulu atau gunakan mode ganti semua.'
      );
      UI.toast('Impor dibatalkan: batas jumlah produk terlampaui.', 'danger');
      return;
    }

    var saved;
    try {
      saved = Store.saveProducts(next);
    } catch (err) {
      showImportError('Gagal menyimpan hasil impor', err && err.message ? err.message : 'Terjadi kesalahan saat menyimpan ke localStorage.');
      UI.toast('Impor gagal disimpan.', 'danger');
      return;
    }

    clearImportState();
    state.loadStatus = 'ok';
    commitProducts(saved);
    if (mode === 'replace') {
      UI.toast('Katalog diganti dengan ' + saved.length + ' produk dari file.', 'success');
    } else {
      UI.toast(
        'Impor selesai: ' + added + ' ditambahkan, ' + updated + ' diperbarui' + (unchanged ? ', ' + unchanged + ' tidak berubah' : '') + '.',
        'success'
      );
    }
  }

  /* ------------------------------------------------------------------------
     Panels & mobile drawer
     ------------------------------------------------------------------------ */

  function activatePanel(name, opts) {
    if (!PANEL_META[name]) name = 'products';
    ui.panel = name;

    var navButtons = document.querySelectorAll('.admin-nav__item[data-panel-target]');
    Array.prototype.forEach.call(navButtons, function (btn) {
      var active = btn.getAttribute('data-panel-target') === name;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    var panels = document.querySelectorAll('.admin-panel[data-panel]');
    Array.prototype.forEach.call(panels, function (panel) {
      panel.hidden = panel.getAttribute('data-panel') !== name;
    });

    var meta = PANEL_META[name];
    els.panelEyebrow.textContent = meta.eyebrow;
    els.panelHeading.textContent = meta.heading;

    if (!opts || !opts.keepDrawer) closeDrawer();

    if (!opts || !opts.silent) {
      try {
        window.history.replaceState(null, '', '#' + name);
      } catch (err) {
        /* ignore */
      }
    }
  }

  function openDrawer() {
    drawerOpen = true;
    els.sidebar.classList.add('is-open');
    els.backdrop.hidden = false;
    els.sidebarToggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('nav-drawer-open');
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    els.sidebar.classList.remove('is-open');
    els.backdrop.hidden = true;
    els.sidebarToggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('nav-drawer-open');
  }

  /* ------------------------------------------------------------------------
     Event binding
     ------------------------------------------------------------------------ */

  function bindAuth() {
    els.setupForm.addEventListener('submit', handleSetupSubmit);
    els.loginForm.addEventListener('submit', handleLoginSubmit);
    els.forgotBtn.addEventListener('click', handleForgot);

    els.setupPass.addEventListener('input', function () {
      setFieldError(els.setupPassError, '');
      setFormAlert(els.setupError, '');
    });
    els.setupConfirm.addEventListener('input', function () {
      setFieldError(els.setupConfirmError, '');
      setFormAlert(els.setupError, '');
    });
    els.loginPass.addEventListener('input', function () {
      if (lockUntil > Date.now()) return;
      setFieldError(els.loginPassError, '');
    });
  }

  function bindShell() {
    els.sidebarToggle.addEventListener('click', function () {
      if (drawerOpen) closeDrawer();
      else openDrawer();
    });
    els.sidebarClose.addEventListener('click', closeDrawer);
    els.backdrop.addEventListener('click', closeDrawer);

    els.search.addEventListener('input', function () {
      ui.search = els.search.value;
      renderRows();
    });
    els.statusFilter.addEventListener('change', function () {
      ui.status = els.statusFilter.value;
      renderRows();
    });
    els.categoryFilter.addEventListener('change', function () {
      ui.category = els.categoryFilter.value;
      renderRows();
    });

    els.rows.addEventListener('click', function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var id = btn.getAttribute('data-id');
      if (action === 'preview') {
        openPreview(id);
      } else if (action === 'edit') {
        var product = findProduct(id);
        if (product) openProductDialog(product);
        else {
          renderAll();
          UI.toast('Produk tidak ditemukan. Katalog mungkin telah berubah.', 'danger');
        }
      } else if (action === 'delete') {
        deleteProduct(id);
      }
    });

    els.rows.addEventListener('change', function (event) {
      var target = event.target;
      if (target && target.getAttribute && target.getAttribute('data-action') === 'quick-status') {
        var row = target.closest ? target.closest('tr') : null;
        var id = row ? row.getAttribute('data-id') : null;
        if (id) changeStatus(id, target.value);
      }
    });
  }

  function bindProductDialog() {
    els.productForm.addEventListener('submit', handleProductSubmit);

    els.productForm.addEventListener('input', function (event) {
      var target = event.target;
      if (!target) return;
      if (target === els.pfImageUrl) {
        applyUrlInput();
        setFieldError(els.pfImageError, '');
      } else {
        clearErrorForInput(target);
      }
      formDirty = true;
      syncFormUI();
    });

    els.productForm.addEventListener('change', function (event) {
      var target = event.target;
      if (target === els.pfImageFile) {
        handleFileSelected(target);
        return;
      }
      if (target === els.pfStatus) {
        clearErrorForInput(target);
        formDirty = true;
        syncFormUI();
      }
    });

    Array.prototype.forEach.call(els.imgTabs, function (btn) {
      btn.addEventListener('click', function () {
        setImageTab(btn.getAttribute('data-img-tab'));
      });
    });

    els.uploadZone.addEventListener('click', function () {
      if (uploadBusy) return;
      els.pfImageFile.click();
    });

    els.productDialog.addEventListener('click', function (event) {
      if (event.target === els.productDialog) {
        requestProductDialogClose();
        return;
      }
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('[data-dialog-close]')) {
        requestProductDialogClose();
        return;
      }
      if (target.closest('[data-action="remove-upload"]')) {
        uploadState = null;
        if (formImage.source === 'upload') formImage = { value: '', source: 'none' };
        formDirty = true;
        setFieldError(els.pfImageError, '');
        renderImageUI();
        syncFormUI();
        return;
      }
      if (target.closest('[data-action="clear-image"]')) {
        els.pfImageUrl.value = '';
        uploadState = null;
        formImage = { value: '', source: 'none' };
        formDirty = true;
        setFieldError(els.pfImageError, '');
        renderImageUI();
        syncFormUI();
      }
    });

    els.productDialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      requestProductDialogClose();
    });

    els.productDialog.addEventListener('close', function () {
      editingId = null;
      formDirty = false;
      uploadBusy = false;
      uploadState = null;
      formImage = { value: '', source: 'none' };
      clearProductErrors();
      setFormAlert(els.productFormAlert, '');
    });
  }

  function bindPreviewDialog() {
    els.previewDialog.addEventListener('click', function (event) {
      if (event.target === els.previewDialog) {
        closeDialog(els.previewDialog);
        return;
      }
      var target = event.target;
      if (!target || !target.closest) return;
      if (target.closest('[data-preview-close]')) {
        closeDialog(els.previewDialog);
        return;
      }
      var editBtn = target.closest('[data-preview-edit]');
      if (editBtn) {
        var id = editBtn.getAttribute('data-preview-edit');
        closeDialog(els.previewDialog);
        var product = findProduct(id);
        if (product) openProductDialog(product);
      }
    });
    els.previewDialog.addEventListener('close', function () {
      els.previewPanel.innerHTML = '';
    });
  }

  function bindConfirmDialog() {
    els.confirmDialog.addEventListener('click', function (event) {
      if (event.target === els.confirmDialog) {
        settleConfirm(false);
        return;
      }
      var target = event.target;
      var btn = target && target.closest ? target.closest('[data-confirm]') : null;
      if (btn) settleConfirm(btn.getAttribute('data-confirm') === 'ok');
    });
    els.confirmDialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      settleConfirm(false);
    });
    els.confirmDialog.addEventListener('close', function () {
      if (confirmState) {
        var resolve = confirmState.resolve;
        confirmState = null;
        resolve(false);
      }
    });
  }

  function bindTransfer() {
    els.importFile.addEventListener('change', function () {
      var file = els.importFile.files && els.importFile.files[0];
      els.importFile.value = '';
      if (file) readImportFile(file);
    });

    Array.prototype.forEach.call(els.importModeInputs, function (radio) {
      radio.addEventListener('change', function () {
        if (importState) renderImportSummary();
      });
    });
  }

  function bindGlobal() {
    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var panelBtn = target.closest('[data-panel-target]');
      if (panelBtn) {
        activatePanel(panelBtn.getAttribute('data-panel-target'));
        return;
      }

      var toggle = target.closest('[data-toggle-password]');
      if (toggle) {
        var input = $(toggle.getAttribute('data-toggle-password'));
        if (input) {
          var show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          toggle.innerHTML = icon(show ? 'eye-off' : 'eye');
          toggle.setAttribute('aria-label', show ? 'Sembunyikan passphrase' : 'Tampilkan passphrase');
        }
        return;
      }

      var actionBtn = target.closest('[data-action]');
      if (!actionBtn) return;
      var action = actionBtn.getAttribute('data-action');
      switch (action) {
        case 'add-product':
          openProductDialog(null);
          break;
        case 'export':
          exportCatalog();
          break;
        case 'copy-json':
          copyCatalogJson();
          break;
        case 'pick-import':
          if (ensureWritable()) els.importFile.click();
          break;
        case 'apply-import':
          applyImport();
          break;
        case 'cancel-import':
          clearImportState();
          break;
        case 'reload-storage':
          reloadFromStorage();
          break;
        case 'reset-defaults':
          confirmResetDefaults();
          break;
        case 'logout':
          logout();
          break;
        case 'reset-admin-filters':
          resetAdminFilters();
          break;
        case 'delete-backup':
          deleteBackup(actionBtn.getAttribute('data-key'));
          break;
        case 'dismiss-alert':
          dismissAlert(actionBtn.getAttribute('data-alert'));
          break;
        default:
          break;
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && drawerOpen) closeDrawer();
    });

    var desktop = window.matchMedia ? window.matchMedia('(min-width: 1025px)') : null;
    if (desktop) {
      var onBreakpoint = function () {
        if (desktop.matches) closeDrawer();
      };
      if (desktop.addEventListener) desktop.addEventListener('change', onBreakpoint);
      else if (desktop.addListener) desktop.addListener(onBreakpoint);
    }

    window.addEventListener('hashchange', function () {
      if (els.adminApp.hidden) return;
      var hash = (window.location.hash || '').replace('#', '');
      if (PANEL_META[hash] && hash !== ui.panel) activatePanel(hash, { silent: true });
    });

    window.addEventListener('storage', function (event) {
      if (event.key === null || event.key === KEYS.products) {
        if (els.adminApp.hidden) return;
        var result = Store.loadProducts();
        state.products = result.products;
        state.storageAvailable = result.storageAvailable;
        state.loadStatus = result.status;
        state.backupKey = result.backupKey || null;
        renderAll();
        if (result.status === 'recovered') {
          UI.toast('Data katalog lokal rusak dan telah dicadangkan. Katalog dikembalikan ke produk bawaan.', 'danger');
        } else {
          UI.toast('Katalog diperbarui dari tab lain.', 'info');
        }
      }
    });

    window.addEventListener('storage', function (event) {
      if (event.key !== KEYS.auth) return;
      if (els.adminApp.hidden) return;
      var auth = readAuth();
      if (!auth.record || fingerprintOf(auth.record) !== authFingerprint) {
        logout(false);
        UI.toast('Kunci admin diubah atau direset di tab lain. Silakan masuk kembali.', 'info');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */

  function cacheEls() {
    els.boot = $('adminBoot');
    els.authScreen = $('authScreen');
    els.adminApp = $('adminApp');

    els.authCard = $('authCard');
    els.authStorageAlert = $('authStorageAlert');
    els.authNotice = $('authNotice');
    els.setupForm = $('setupForm');
    els.setupPass = $('setupPass');
    els.setupConfirm = $('setupConfirm');
    els.setupHint = $('setupHint');
    els.setupSubmit = $('setupSubmit');
    els.setupError = $('setupError');
    els.setupPassError = $('setupPassError');
    els.setupConfirmError = $('setupConfirmError');
    els.loginForm = $('loginForm');
    els.loginPass = $('loginPass');
    els.loginSubmit = $('loginSubmit');
    els.loginHint = $('loginHint');
    els.loginPassError = $('loginPassError');
    els.forgotBtn = $('forgotBtn');

    els.sidebar = $('adminSidebar');
    els.sidebarClose = $('sidebarClose');
    els.sidebarToggle = $('sidebarToggle');
    els.backdrop = $('sidebarBackdrop');
    els.panelEyebrow = $('panelEyebrow');
    els.panelHeading = $('panelHeading');
    els.storageAlert = $('storageAlert');
    els.navCount = $('navProductCount');

    els.statTotal = $('statTotal');
    els.statActive = $('statActive');
    els.statLimited = $('statLimited');
    els.statSoldout = $('statSoldout');
    els.statDraft = $('statDraft');
    els.search = $('adminSearch');
    els.statusFilter = $('adminStatusFilter');
    els.categoryFilter = $('adminCategoryFilter');
    els.rows = $('adminProductRows');
    els.empty = $('adminEmpty');
    els.addProductBtn = $('addProductBtn');

    els.exportCount = $('exportCount');
    els.importFile = $('importFile');
    els.importPickBtn = $('importPickBtn');
    els.importError = $('importError');
    els.importSummary = $('importSummary');
    els.importFileName = $('importFileName');
    els.importFileMeta = $('importFileMeta');
    els.importTotal = $('importTotal');
    els.importNew = $('importNew');
    els.importUpdate = $('importUpdate');
    els.importSame = $('importSame');
    els.importEffect = $('importEffect');
    els.importModeInputs = els.importSummary.querySelectorAll('input[name="importMode"]');
    els.backupWrap = $('backupWrap');
    els.backupList = $('backupList');
    els.storageFill = $('storageFill');
    els.storageBarWrap = $('storageBarWrap');
    els.storageText = $('storageText');
    els.storageNote = $('storageNote');
    els.resetDefaultsBtn = $('resetDefaultsBtn');

    els.productDialog = $('productDialog');
    els.productForm = $('productForm');
    els.productDialogEyebrow = $('productDialogEyebrow');
    els.productDialogTitle = $('productDialogTitle');
    els.productDialogNote = $('productDialogNote');
    els.productSaveLabel = $('productSaveLabel');
    els.productFormAlert = $('productFormAlert');

    els.pfName = $('pfName');
    els.pfCategory = $('pfCategory');
    els.pfPrice = $('pfPrice');
    els.pfStatus = $('pfStatus');
    els.pfDescription = $('pfDescription');
    els.pfImageUrl = $('pfImageUrl');
    els.pfImageFile = $('pfImageFile');
    els.categoryDatalist = $('categoryOptions');
    els.pfNameCount = $('pfNameCount');
    els.pfCategoryCount = $('pfCategoryCount');
    els.pfDescriptionCount = $('pfDescriptionCount');
    els.pfNameError = $('pfNameError');
    els.pfCategoryError = $('pfCategoryError');
    els.pfPriceError = $('pfPriceError');
    els.pfDescriptionError = $('pfDescriptionError');
    els.pfImageError = $('pfImageError');
    els.pfPriceHint = $('pfPriceHint');
    els.pfStatusHint = $('pfStatusHint');

    els.imgTabs = els.productDialog.querySelectorAll('[data-img-tab]');
    els.imgPanelUrl = $('imgPanelUrl');
    els.imgPanelUpload = $('imgPanelUpload');
    els.uploadZone = $('uploadZone');
    els.uploadZoneTitle = $('uploadZoneTitle');
    els.uploadZoneSub = $('uploadZoneSub');
    els.uploadResult = $('uploadResult');
    els.uploadThumb = $('uploadThumb');
    els.uploadName = $('uploadName');
    els.uploadInfo = $('uploadInfo');
    els.imageCurrent = $('imageCurrent');
    els.imageCurrentBadge = $('imageCurrentBadge');

    els.pvCard = $('pvCard');
    els.pvImage = $('pvImage');
    els.pvStatus = $('pvStatus');
    els.pvCategory = $('pvCategory');
    els.pvName = $('pvName');
    els.pvDescription = $('pvDescription');
    els.pvPrice = $('pvPrice');
    els.pvVisibility = $('pvVisibility');

    els.previewDialog = $('previewDialog');
    els.previewPanel = $('previewModalPanel');

    els.confirmDialog = $('confirmDialog');
    els.confirmIcon = $('confirmIcon');
    els.confirmTitle = $('confirmTitle');
    els.confirmText = $('confirmText');
    els.confirmOk = $('confirmOk');
    els.confirmCancel = $('confirmCancel');
  }

  function init() {
    cacheEls();
    populateStatusSelect();
    bindAuth();
    bindShell();
    bindProductDialog();
    bindPreviewDialog();
    bindConfirmDialog();
    bindTransfer();
    bindGlobal();

    var auth = readAuth();
    if (auth.record) {
      var session = readSession();
      if (session && session.fp === fingerprintOf(auth.record)) {
        enterApp(auth.record);
        return;
      }
    }
    showAuthView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
