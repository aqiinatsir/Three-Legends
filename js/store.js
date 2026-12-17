/* ==========================================================================
   THREE LEGEND — Catalog data layer (localStorage)
   Shared by the public catalog, home showcase, and admin dashboard.
   ========================================================================== */

(function () {
  'use strict';

  var APP_ID = 'three-legend';
  var EXPORT_TYPE = 'p2w-catalog';
  var EXPORT_VERSION = 1;

  var KEYS = Object.freeze({
    products: 'tl_products_v1',
    auth: 'tl_admin_auth_v1',
    session: 'tl_admin_session_v1'
  });

  var STATUS = Object.freeze({
    active: Object.freeze({ label: 'Tersedia', tone: 'success', publicVisible: true, orderable: true }),
    limited: Object.freeze({ label: 'Langka', tone: 'warning', publicVisible: true, orderable: true }),
    soldout: Object.freeze({ label: 'Habis', tone: 'danger', publicVisible: true, orderable: false }),
    draft: Object.freeze({ label: 'Draft', tone: 'muted', publicVisible: false, orderable: false })
  });

  var STATUS_ORDER = Object.freeze(['active', 'limited', 'soldout', 'draft']);

  var LIMITS = Object.freeze({
    nameMin: 3,
    nameMax: 64,
    descMin: 10,
    descMax: 400,
    catMin: 2,
    catMax: 30,
    priceMax: 1000000000,
    imageUrlMax: 2048,
    uploadMaxChars: 520000,
    uploadInputMaxBytes: 2 * 1024 * 1024,
    importFileMaxBytes: 5 * 1024 * 1024,
    maxProducts: 500,
    storageEstimate: 5 * 1024 * 1024
  });

  var DEFAULT_PRODUCTS = [
    {
      id: 'seed-blade-ascendant',
      name: 'Blade Ascendant',
      description: 'Pedang legenda bermata fajar dengan rune ember yang menyala. Termasuk effect trail eksklusif dan gelar "Fajar Pertama" untuk akunmu.',
      price: 49000,
      category: 'Senjata',
      image: 'assets/images/products/blade-ascendant.webp',
      imageSource: 'asset',
      status: 'active',
      createdAt: '2026-12-15T09:00:00.000Z',
      updatedAt: '2026-12-15T09:00:00.000Z'
    },
    {
      id: 'seed-arcane-sovereign',
      name: 'Arcane Sovereign',
      description: 'Relikui bola arcana yang menyimpan badai biru purba. Membuka akses skin staf kosmik, animasi cast khusus, dan satu slot skill pasif tambahan.',
      price: 79000,
      category: 'Sihir',
      image: 'assets/images/products/arcane-sovereign.webp',
      imageSource: 'asset',
      status: 'active',
      createdAt: '2026-12-14T09:00:00.000Z',
      updatedAt: '2026-12-14T09:00:00.000Z'
    },
    {
      id: 'seed-shadow-monarch',
      name: 'Shadow Monarch',
      description: 'Sepasang bilah obsidian untuk penjelajah senja. Dilengkapi jubah kabut ungu, emote bayangan, dan akses awal menuju dungeon Nocturne.',
      price: 89000,
      category: 'Bayangan',
      image: 'assets/images/products/shadow-monarch.webp',
      imageSource: 'asset',
      status: 'limited',
      createdAt: '2026-12-13T09:00:00.000Z',
      updatedAt: '2026-12-13T09:00:00.000Z'
    },
    {
      id: 'seed-peti-celestial',
      name: 'Peti Celestial',
      description: 'Peti langit berisi tumpukan koin ember, permata langka, dan satu kunci relikui musiman. Cocok untuk mempercepat perjalanan awal musimmu.',
      price: 149000,
      category: 'Bundle',
      image: 'assets/images/products/peti-celestial.webp',
      imageSource: 'asset',
      status: 'active',
      createdAt: '2026-12-12T09:00:00.000Z',
      updatedAt: '2026-12-12T09:00:00.000Z'
    },
    {
      id: 'seed-ember-dragon',
      name: 'Ember Dragon',
      description: 'Tunggangan naga obsidian dengan sayap membara. Terbang lebih cepat di seluruh realm dan tinggalkan jejak api di langit Eclipse.',
      price: 129000,
      category: 'Tunggangan',
      image: 'assets/images/products/ember-dragon.webp',
      imageSource: 'asset',
      status: 'soldout',
      createdAt: '2026-12-11T09:00:00.000Z',
      updatedAt: '2026-12-11T09:00:00.000Z'
    },
    {
      id: 'seed-trinitas-bundle',
      name: 'Trinitas Bundle',
      description: 'Paket lengkap tiga faksi: pedang fajar, bola arcana, dan bilah senja dalam satu mahkota Trinitas. Termasuk gelar "Tiga Takdir" dan bingkai profil animasi.',
      price: 249000,
      category: 'Bundle',
      image: 'assets/images/products/trinitas-bundle.webp',
      imageSource: 'asset',
      status: 'limited',
      createdAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z'
    }
  ];

  var ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
  var ASSET_RE = /^\/?assets\/[A-Za-z0-9_\-/]+\.(?:png|jpe?g|webp|gif|svg|avif)$/i;
  var REMOTE_RE = /^https?:\/\/[^\s<>"']+$/i;
  var DATA_PREFIX_RE = /^data:image\/(?:png|jpeg|webp);base64,/i;
  var BASE64_RE = /^[A-Za-z0-9+/=]+$/;

  var idCounter = 0;

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function cloneJSON(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function generateId() {
    idCounter += 1;
    return 'p-' + Date.now().toString(36) + '-' + idCounter.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normalizeSpaces(text) {
    return text.replace(/\s+/g, ' ').trim();
  }

  function normalizeDate(value, fallback) {
    if (typeof value === 'string' && value.trim()) {
      var time = Date.parse(value);
      if (!Number.isNaN(time)) return new Date(time).toISOString();
    }
    return fallback;
  }

  function cleanImageString(value) {
    var image = value.trim();
    if (image.indexOf('./') === 0) image = image.slice(2);
    return image;
  }

  /**
   * Returns 'none' | 'upload' | 'url' | 'asset' | 'invalid'.
   * Length limits are validated separately so callers can give precise errors.
   */
  function classifyImage(image) {
    if (!image) return 'none';

    if (DATA_PREFIX_RE.test(image)) {
      var comma = image.indexOf(',');
      var payload = image.slice(comma + 1);
      return payload.length > 0 && BASE64_RE.test(payload) ? 'upload' : 'invalid';
    }

    if (REMOTE_RE.test(image)) return 'url';

    if (ASSET_RE.test(image) && image.indexOf('..') === -1) return 'asset';

    return 'invalid';
  }

  function isDataImageSizeValid(image) {
    return image.length <= LIMITS.uploadMaxChars;
  }

  function hasProductStorage() {
    try {
      return typeof window !== 'undefined' && !!window.localStorage;
    } catch (err) {
      return false;
    }
  }

  function isStorageAvailable() {
    if (!hasProductStorage()) return false;
    try {
      var probe = '__tl_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     Product validation & normalization
     ------------------------------------------------------------------------ */

  function normalizeProduct(raw, options) {
    var opts = options || {};
    var requireId = !!opts.requireId;
    var now = opts.now || new Date().toISOString();
    var errors = [];

    if (!isPlainObject(raw)) {
      return { product: null, errors: ['harus berupa objek produk.'] };
    }

    var name = typeof raw.name === 'string' ? normalizeSpaces(raw.name) : '';
    if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) {
      errors.push('nama produk harus ' + LIMITS.nameMin + '–' + LIMITS.nameMax + ' karakter.');
    }

    var description = '';
    if (typeof raw.description === 'string') {
      description = raw.description.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    }
    if (description.length < LIMITS.descMin || description.length > LIMITS.descMax) {
      errors.push('deskripsi harus ' + LIMITS.descMin + '–' + LIMITS.descMax + ' karakter.');
    }

    var price = raw.price;
    if (typeof price === 'string' && /^\d+$/.test(price.trim())) {
      price = Number(price.trim());
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || !Number.isInteger(price) || price < 0 || price > LIMITS.priceMax) {
      errors.push('harga harus bilangan bulat antara 0 dan ' + LIMITS.priceMax.toLocaleString('id-ID') + '.');
    }

    var category = typeof raw.category === 'string' ? normalizeSpaces(raw.category) : '';
    if (category.length < LIMITS.catMin || category.length > LIMITS.catMax) {
      errors.push('kategori harus ' + LIMITS.catMin + '–' + LIMITS.catMax + ' karakter.');
    }

    var status = typeof raw.status === 'string' ? raw.status.trim() : '';
    if (!Object.prototype.hasOwnProperty.call(STATUS, status)) {
      errors.push('status harus salah satu dari: ' + STATUS_ORDER.join(', ') + '.');
    }

    var image = '';
    if (typeof raw.image === 'string') {
      image = cleanImageString(raw.image);
    } else if (raw.image != null) {
      errors.push('gambar harus berupa string.');
    }

    var inferredSource = classifyImage(image);
    if (inferredSource === 'invalid') {
      errors.push('gambar harus berupa URL http(s), path assets/..., data URL unggahan, atau dikosongkan.');
    } else if (inferredSource === 'upload' && !isDataImageSizeValid(image)) {
      errors.push('gambar unggahan terlalu besar untuk disimpan di localStorage.');
    } else if (inferredSource === 'url' && image.length > LIMITS.imageUrlMax) {
      errors.push('URL gambar terlalu panjang (maksimal ' + LIMITS.imageUrlMax + ' karakter).');
    }

    var imageSource = inferredSource === 'invalid' ? 'none' : inferredSource;
    if (raw.imageSource != null) {
      if (['url', 'upload', 'asset', 'none'].indexOf(raw.imageSource) === -1) {
        errors.push('imageSource harus salah satu dari: url, upload, asset, none.');
      } else if (inferredSource !== 'invalid' && raw.imageSource !== inferredSource) {
        errors.push('imageSource tidak sesuai dengan data gambar.');
      } else {
        imageSource = raw.imageSource;
      }
    }

    var id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (requireId) {
      if (!ID_RE.test(id)) errors.push('ID produk tidak valid.');
    } else if (id && !ID_RE.test(id)) {
      errors.push('ID produk hanya boleh berisi huruf, angka, tanda hubung, dan garis bawah (maksimal 64 karakter).');
    }
    if (!id) id = generateId();

    var createdAt = normalizeDate(raw.createdAt, now);
    var updatedAt = normalizeDate(raw.updatedAt, createdAt);

    if (errors.length) {
      return { product: null, errors: errors };
    }

    return {
      product: {
        id: id,
        name: name,
        description: description,
        price: price,
        category: category,
        image: image,
        imageSource: imageSource,
        status: status,
        createdAt: createdAt,
        updatedAt: updatedAt
      },
      errors: []
    };
  }

  /**
   * Validates either an export wrapper or a raw array of products.
   * Returns { ok, errors, products }. When ok is false, products is empty.
   */
  function validatePayload(payload, options) {
    var opts = options || {};
    var requireIds = !!opts.requireId;
    var errors = [];
    var list = payload;

    if (isPlainObject(payload)) {
      if (payload.app != null && payload.app !== APP_ID) {
        errors.push('File ini bukan katalog ' + APP_ID + ' (app tidak dikenali).');
      }
      if (payload.type != null && payload.type !== EXPORT_TYPE) {
        errors.push('Tipe file tidak dikenali. Gunakan file hasil ekspor katalog P2W Three Legend.');
      }
      if (typeof payload.version === 'number' && payload.version > EXPORT_VERSION) {
        errors.push('Versi file (' + payload.version + ') lebih baru dari versi yang didukung (' + EXPORT_VERSION + ').');
      }
      list = payload.products;
    }

    if (!Array.isArray(list)) {
      errors.push('Format JSON tidak dikenali. Gunakan file hasil ekspor Three Legend atau array produk.');
      return { ok: false, errors: errors, products: [] };
    }

    if (list.length > LIMITS.maxProducts) {
      errors.push('Jumlah produk melebihi batas maksimum ' + LIMITS.maxProducts + '.');
      return { ok: false, errors: errors, products: [] };
    }

    var now = new Date().toISOString();
    var products = [];
    var seenIds = Object.create(null);

    list.forEach(function (raw, index) {
      var result = normalizeProduct(raw, { requireId: requireIds, now: now });
      if (result.errors.length) {
        result.errors.forEach(function (message) {
          errors.push('Produk #' + (index + 1) + ': ' + message);
        });
        return;
      }
      if (seenIds[result.product.id]) {
        errors.push('Produk #' + (index + 1) + ': ID "' + result.product.id + '" duplikat di dalam file.');
        return;
      }
      seenIds[result.product.id] = true;
      products.push(result.product);
    });

    if (errors.length) {
      return { ok: false, errors: errors, products: [] };
    }

    return { ok: true, errors: [], products: products };
  }

  /* ------------------------------------------------------------------------
     Storage operations
     ------------------------------------------------------------------------ */

  function getDefaults() {
    return cloneJSON(DEFAULT_PRODUCTS);
  }

  function recoverCorruptRaw(raw) {
    var backupKey = null;
    try {
      backupKey = KEYS.products + '_backup_' + Date.now();
      window.localStorage.setItem(backupKey, raw);
    } catch (err) {
      backupKey = null;
    }

    var seeded = getDefaults();
    try {
      window.localStorage.setItem(KEYS.products, JSON.stringify(seeded));
    } catch (err) {
      return { products: seeded, status: 'unavailable', storageAvailable: false, backupKey: backupKey };
    }
    return { products: seeded, status: 'recovered', storageAvailable: true, backupKey: backupKey };
  }

  /**
   * Loads products from localStorage.
   * status: 'ok' | 'seeded' | 'recovered' | 'unavailable'
   */
  function loadProducts() {
    if (!isStorageAvailable()) {
      return { products: getDefaults(), status: 'unavailable', storageAvailable: false, backupKey: null };
    }

    var raw = null;
    try {
      raw = window.localStorage.getItem(KEYS.products);
    } catch (err) {
      return { products: getDefaults(), status: 'unavailable', storageAvailable: false, backupKey: null };
    }

    if (raw === null) {
      var seeded = getDefaults();
      try {
        window.localStorage.setItem(KEYS.products, JSON.stringify(seeded));
      } catch (err) {
        return { products: seeded, status: 'unavailable', storageAvailable: false, backupKey: null };
      }
      return { products: seeded, status: 'seeded', storageAvailable: true, backupKey: null };
    }

    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return recoverCorruptRaw(raw);
    }

    if (!Array.isArray(parsed)) {
      return recoverCorruptRaw(raw);
    }

    var result = validatePayload(parsed, { requireId: true });
    if (!result.ok) {
      return recoverCorruptRaw(raw);
    }

    return { products: result.products, status: 'ok', storageAvailable: true, backupKey: null };
  }

  /**
   * Validates and persists products. Returns the normalized product list.
   * Throws an Error with a user-friendly message on validation or quota failure.
   */
  function saveProducts(products) {
    var result = validatePayload(products, { requireId: true });
    if (!result.ok) {
      throw new Error(result.errors[0] || 'Data produk tidak valid.');
    }

    if (!isStorageAvailable()) {
      throw new Error('Penyimpanan lokal (localStorage) tidak tersedia di browser ini.');
    }

    try {
      window.localStorage.setItem(KEYS.products, JSON.stringify(result.products));
    } catch (err) {
      var quotaExceeded =
        err &&
        (err.name === 'QuotaExceededError' ||
          err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
          err.code === 22 ||
          err.code === 1014);
      if (quotaExceeded) {
        throw new Error('Penyimpanan browser penuh. Hapus produk lain, gunakan URL gambar, atau perkecil gambar sebelum menyimpan.');
      }
      throw new Error('Gagal menyimpan data ke localStorage. Pastikan penyimpanan situs tidak diblokir.');
    }

    return result.products;
  }

  function exportPayload(products) {
    var list = Array.isArray(products) ? cloneJSON(products) : [];
    return {
      app: APP_ID,
      type: EXPORT_TYPE,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      count: list.length,
      products: list
    };
  }

  function getUsage() {
    var available = isStorageAvailable();
    var used = 0;
    if (available) {
      try {
        var raw = window.localStorage.getItem(KEYS.products);
        used = raw ? new Blob([raw]).size : 0;
      } catch (err) {
        available = false;
        used = 0;
      }
    }
    return {
      used: used,
      total: LIMITS.storageEstimate,
      available: available,
      percent: Math.min(100, (used / LIMITS.storageEstimate) * 100)
    };
  }

  /* ------------------------------------------------------------------------
     Asset URL helpers
     ------------------------------------------------------------------------ */

  function basePrefix() {
    try {
      return document.documentElement.getAttribute('data-base') || '';
    } catch (err) {
      return '';
    }
  }

  function resolveAsset(path, base) {
    var prefix = base == null ? basePrefix() : base;
    if (!path) return prefix + 'assets/images/product-placeholder.svg';
    if (path.indexOf('data:') === 0) return path;
    if (/^https?:\/\//i.test(path)) return path;
    if (path.charAt(0) === '/') return path;
    return prefix + path.replace(/^\.\//, '');
  }

  function imageUrl(product) {
    return resolveAsset(product && typeof product.image === 'string' ? product.image : '', null);
  }

  function placeholderUrl() {
    return resolveAsset('', null);
  }

  /* ------------------------------------------------------------------------
     Public API
     ------------------------------------------------------------------------ */

  window.TLStore = {
    APP_ID: APP_ID,
    EXPORT_TYPE: EXPORT_TYPE,
    EXPORT_VERSION: EXPORT_VERSION,
    KEYS: KEYS,
    STATUS: STATUS,
    STATUS_ORDER: STATUS_ORDER,
    LIMITS: LIMITS,
    getDefaults: getDefaults,
    loadProducts: loadProducts,
    saveProducts: saveProducts,
    exportPayload: exportPayload,
    validatePayload: validatePayload,
    getUsage: getUsage,
    classifyImage: classifyImage,
    cleanImageString: cleanImageString,
    resolveAsset: resolveAsset,
    imageUrl: imageUrl,
    placeholderUrl: placeholderUrl,
    isStorageAvailable: isStorageAvailable
  };
})();
