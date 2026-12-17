/* ==========================================================================
   THREE LEGEND — P2W catalog
   Home showcase, catalog filters, product detail modal, clipboard summary.
   ========================================================================== */

(function () {
  'use strict';

  var state = {
    products: [],
    category: '',
    query: '',
    sort: 'curated',
    status: 'ok'
  };

  var activeProductId = null;
  var els = {};
  var homeGrid = null;

  function esc(value) {
    return window.TLUI.escapeHTML(value);
  }

  function icon(name, className) {
    return window.TLUI.icon(name, className);
  }

  function isPublic(product) {
    var meta = window.TLStore.STATUS[product.status];
    return !!(meta && meta.publicVisible);
  }

  function visibleProducts() {
    return state.products.filter(isPublic);
  }

  function productImage(product) {
    return window.TLStore.imageUrl(product);
  }

  function statusBadge(statusKey) {
    var meta = window.TLStore.STATUS[statusKey];
    if (!meta) return '';
    return '<span class="badge badge--' + meta.tone + '">' + esc(meta.label) + '</span>';
  }

  /* ------------------------------------------------------------------------
     Card markup
     ------------------------------------------------------------------------ */

  function cardMarkup(product, index, mode) {
    var meta = window.TLStore.STATUS[product.status];
    var soldout = !meta.orderable;
    var image = productImage(product);
    var name = esc(product.name);
    var classes = 'product-card' + (soldout ? ' product-card--soldout' : '');
    var mediaInner =
      '<img src="' + esc(image) + '" alt="' + name + '" width="760" height="760" loading="lazy" decoding="async">' +
      '<span class="product-card__shade" aria-hidden="true"></span>' +
      '<span class="product-card__status">' + statusBadge(product.status) + '</span>' +
      '<span class="product-card__cat">' + esc(product.category) + '</span>';

    var media;
    var cta;
    if (mode === 'home') {
      var href = 'p2w.html?produk=' + encodeURIComponent(product.id) + '#katalog';
      media =
        '<a class="product-card__media" href="' + esc(href) + '" aria-label="Lihat detail ' + name + '">' +
        mediaInner +
        '</a>';
      cta =
        '<a class="btn btn--soft btn--sm product-card__cta" href="' + esc(href) + '">Lihat Detail' + icon('arrow-right') + '</a>';
    } else {
      media =
        '<button class="product-card__media" type="button" data-open-product="' + esc(product.id) + '" aria-label="Lihat detail ' + name + '">' +
        mediaInner +
        '</button>';
      cta =
        '<button class="btn btn--soft btn--sm product-card__cta" type="button" data-open-product="' + esc(product.id) + '">Lihat Detail' +
        icon('arrow-right') +
        '</button>';
    }

    return (
      '<article class="' + classes + '" style="--i:' + index + '">' +
      media +
      '<div class="product-card__body">' +
      '<h3 class="product-card__title">' + name + '</h3>' +
      '<p class="product-card__desc">' + esc(product.description) + '</p>' +
      '<div class="product-card__foot">' +
      '<div class="price"><span class="price__label">Harga</span><span class="price__value">' + esc(window.TLUI.formatRupiah(product.price)) + '</span></div>' +
      cta +
      '</div>' +
      '</div>' +
      '</article>'
    );
  }

  function emptyMarkup(title, text, actionLabel) {
    return (
      '<div class="empty-state">' +
      '<span class="empty-state__icon">' + icon(actionLabel ? 'search' : 'box') + '</span>' +
      '<h3 class="empty-state__title">' + esc(title) + '</h3>' +
      '<p class="empty-state__text">' + esc(text) + '</p>' +
      (actionLabel ? '<button class="btn btn--ghost btn--sm" type="button" data-reset-filters>' + esc(actionLabel) + '</button>' : '') +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------------
     Home showcase
     ------------------------------------------------------------------------ */

  function renderHome() {
    if (!homeGrid) return;
    var list = visibleProducts();
    var rank = { active: 0, limited: 1, soldout: 2 };
    list = list
      .map(function (product, index) {
        return { product: product, index: index };
      })
      .sort(function (a, b) {
        var diff = (rank[a.product.status] || 0) - (rank[b.product.status] || 0);
        return diff !== 0 ? diff : a.index - b.index;
      })
      .map(function (item) {
        return item.product;
      })
      .slice(0, 3);

    if (!list.length) {
      homeGrid.innerHTML = emptyMarkup(
        'Belum ada paket untuk ditampilkan.',
        'Katalog di browser ini masih kosong. Produk yang ditambahkan lewat dashboard admin hanya tersimpan di browser yang sama.'
      );
      return;
    }

    homeGrid.innerHTML = list
      .map(function (product, index) {
        return cardMarkup(product, index, 'home');
      })
      .join('');
  }

  /* ------------------------------------------------------------------------
     Catalog page
     ------------------------------------------------------------------------ */

  function categoriesOf(list) {
    var map = Object.create(null);
    var order = [];
    list.forEach(function (product) {
      if (!map[product.category]) {
        map[product.category] = 0;
        order.push(product.category);
      }
      map[product.category] += 1;
    });
    return order.map(function (name) {
      return { name: name, count: map[name] };
    });
  }

  function renderChips(list) {
    if (!els.chips) return;
    var cats = categoriesOf(list);
    var current = state.category;
    var stillExists = cats.some(function (cat) {
      return cat.name === current;
    });
    if (current && !stillExists) state.category = '';

    var html =
      '<button type="button" class="filter-chip" data-category="" aria-pressed="' + (state.category === '' ? 'true' : 'false') + '">' +
      'Semua <span class="filter-chip__count">' + list.length + '</span>' +
      '</button>';

    html += cats
      .map(function (cat) {
        return (
          '<button type="button" class="filter-chip" data-category="' + esc(cat.name) + '" aria-pressed="' +
          (state.category === cat.name ? 'true' : 'false') +
          '">' +
          esc(cat.name) +
          ' <span class="filter-chip__count">' + cat.count + '</span>' +
          '</button>'
        );
      })
      .join('');

    els.chips.innerHTML = html;
  }

  function applyFilters(list) {
    var query = state.query;
    var filtered = list.filter(function (product) {
      if (state.category && product.category !== state.category) return false;
      if (!query) return true;
      var haystack = (product.name + ' ' + product.category + ' ' + product.description).toLowerCase();
      return haystack.indexOf(query) !== -1;
    });

    var sorted = filtered.slice();
    if (state.sort === 'price-asc') {
      sorted.sort(function (a, b) {
        return a.price - b.price;
      });
    } else if (state.sort === 'price-desc') {
      sorted.sort(function (a, b) {
        return b.price - a.price;
      });
    } else if (state.sort === 'name-asc') {
      sorted.sort(function (a, b) {
        return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
      });
    } else if (state.sort === 'newest') {
      sorted.sort(function (a, b) {
        return (Date.parse(b.updatedAt || b.createdAt) || 0) - (Date.parse(a.updatedAt || a.createdAt) || 0);
      });
    }
    return sorted;
  }

  function renderCatalog() {
    if (!els.grid) return;
    var list = visibleProducts();

    renderChips(list);

    var filtered = applyFilters(list);
    var total = list.length;

    if (els.count) {
      if (!total) {
        els.count.innerHTML = 'Belum ada paket di katalog';
      } else if (!filtered.length) {
        els.count.innerHTML = 'Tidak ada paket yang cocok dari <strong>' + total + '</strong> paket';
      } else if (filtered.length === total) {
        els.count.innerHTML = 'Menampilkan <strong>' + total + '</strong> paket';
      } else {
        els.count.innerHTML = 'Menampilkan <strong>' + filtered.length + '</strong> dari <strong>' + total + '</strong> paket';
      }
    }

    if (!filtered.length) {
      els.grid.innerHTML = '';
      if (els.empty) {
        if (!total) {
          els.empty.innerHTML = emptyMarkup(
            'Katalog masih kosong.',
            'Belum ada produk yang ditampilkan di browser ini. Produk yang ditambahkan melalui dashboard admin hanya tersimpan di browser yang sama dan tidak tersinkron ke pengunjung lain.'
          );
        } else {
          els.empty.innerHTML = emptyMarkup(
            'Tidak ada paket yang cocok.',
            'Coba kata kunci lain atau tampilkan semua kategori untuk melihat seluruh katalog.',
            'Reset filter'
          );
        }
      }
      return;
    }

    if (els.empty) els.empty.innerHTML = '';
    els.grid.innerHTML = filtered
      .map(function (product, index) {
        return cardMarkup(product, index, 'catalog');
      })
      .join('');
  }

  function refresh() {
    var result = window.TLStore.loadProducts();
    state.products = result.products;
    state.status = result.status;

    if (result.status === 'recovered') {
      window.TLUI.toast('Data katalog lokal rusak dan telah dicadangkan otomatis. Katalog dikembalikan ke daftar bawaan.', 'danger');
    } else if (result.status === 'unavailable') {
      window.TLUI.toast('Penyimpanan lokal tidak tersedia di browser ini. Menampilkan katalog bawaan.', 'info');
    }

    renderHome();
    renderCatalog();
    syncOpenModal();
  }

  /* ------------------------------------------------------------------------
     Product detail modal
     ------------------------------------------------------------------------ */

  function findProduct(id) {
    for (var i = 0; i < state.products.length; i += 1) {
      if (state.products[i].id === id) return state.products[i];
    }
    return null;
  }

  function modalOpen() {
    return !!(els.modal && (els.modal.open || els.modal.hasAttribute('open')));
  }

  function openModal(id) {
    if (!els.modal || !els.panel) return;
    var product = findProduct(id);
    if (!product || !isPublic(product)) return;

    var meta = window.TLStore.STATUS[product.status];
    var orderable = meta.orderable;
    var image = productImage(product);

    var noteText = orderable
      ? 'Tombol pesan menyalin ringkasan pesanan ke clipboard. Situs ini tidak memproses pembayaran otomatis — konfirmasi stok, pembayaran, dan pengiriman dilakukan manual oleh admin resmi.'
      : 'Stok paket ini sedang habis, jadi ringkasan pesanan tidak dapat disalin. Hubungi admin resmi melalui kanal komunitas untuk informasi restock.';

    var actions = orderable
      ? '<button class="btn btn--primary btn--lg" type="button" data-order-product>' +
        icon('copy') +
        '<span data-order-label>Salin Ringkasan Pesanan</span>' +
        '</button>'
      : '<button class="btn btn--primary btn--lg" type="button" disabled>' +
        icon('copy') +
        '<span>Stok Habis</span>' +
        '</button>';

    actions +=
      '<button class="btn btn--ghost btn--lg" type="button" data-modal-close>' +
      icon('close') +
      'Tutup' +
      '</button>';

    els.panel.innerHTML =
      '<div class="product-modal__media">' +
      '<img src="' + esc(image) + '" alt="' + esc(product.name) + '" width="760" height="760" decoding="async">' +
      '</div>' +
      '<button class="product-modal__close" type="button" data-modal-close aria-label="Tutup detail produk">' + icon('close') + '</button>' +
      '<div class="product-modal__content">' +
      '<div class="product-modal__badges">' +
      statusBadge(product.status) +
      '<span class="badge badge--plain badge--violet">' + esc(product.category) + '</span>' +
      '</div>' +
      '<h2 class="product-modal__title" id="productModalTitle">' + esc(product.name) + '</h2>' +
      '<div class="product-modal__price">' +
      '<span class="price__label">Harga</span>' +
      '<span class="price__value">' + esc(window.TLUI.formatRupiah(product.price)) + '</span>' +
      '</div>' +
      '<p class="product-modal__desc">' + esc(product.description) + '</p>' +
      '<div class="product-modal__divider" role="presentation"></div>' +
      '<div class="product-modal__info">' +
      '<div class="product-modal__info-item"><span class="product-modal__info-label">Kategori</span><span class="product-modal__info-value">' + esc(product.category) + '</span></div>' +
      '<div class="product-modal__info-item"><span class="product-modal__info-label">Status</span><span class="product-modal__info-value">' + esc(meta.label) + '</span></div>' +
      '<div class="product-modal__info-item"><span class="product-modal__info-label">Kode Produk</span><span class="product-modal__info-value">' + esc(product.id) + '</span></div>' +
      '<div class="product-modal__info-item"><span class="product-modal__info-label">Diperbarui</span><span class="product-modal__info-value">' + esc(window.TLUI.formatDate(product.updatedAt || product.createdAt)) + '</span></div>' +
      '</div>' +
      '<div class="product-modal__note" role="note">' + icon('info') + '<span>' + esc(noteText) + '</span></div>' +
      '<div class="product-modal__actions">' + actions + '</div>' +
      '</div>';

    activeProductId = product.id;

    if (typeof els.modal.showModal === 'function') {
      if (!els.modal.open) els.modal.showModal();
    } else {
      els.modal.setAttribute('open', '');
    }
  }

  function closeModal() {
    if (!els.modal || !modalOpen()) return;
    if (typeof els.modal.close === 'function') els.modal.close();
    else {
      els.modal.removeAttribute('open');
      clearModal();
    }
  }

  function clearModal() {
    activeProductId = null;
    if (els.panel) els.panel.innerHTML = '';
  }

  function syncOpenModal() {
    if (!activeProductId || !modalOpen()) return;
    var product = findProduct(activeProductId);
    if (!product || !isPublic(product)) {
      closeModal();
    }
  }

  function orderSummary(product) {
    var meta = window.TLStore.STATUS[product.status];
    var lines = [
      'PESANAN THREE LEGEND — ECLIPSE ERA',
      '------------------------------------',
      'Produk    : ' + product.name,
      'Kategori  : ' + product.category,
      'Harga     : ' + window.TLUI.formatRupiah(product.price),
      'Status    : ' + meta.label,
      'Kode      : ' + product.id,
      '------------------------------------',
      'Halo admin, saya ingin memesan paket di atas. Mohon konfirmasi stok dan langkah pembayarannya.',
      '(Ringkasan dibuat dari katalog lokal situs Three Legend.)'
    ];
    return lines.join('\n');
  }

  function handleOrder(button) {
    if (!activeProductId) return;
    var product = findProduct(activeProductId);
    if (!product) return;
    var meta = window.TLStore.STATUS[product.status];
    if (!meta || !meta.orderable) return;

    var label = button.querySelector('[data-order-label]');
    window.TLUI.copyText(orderSummary(product)).then(function (ok) {
      if (ok) {
        window.TLUI.toast('Ringkasan pesanan disalin ke clipboard.', 'success');
        if (label) {
          label.textContent = 'Tersalin!';
          window.setTimeout(function () {
            if (!label.isConnected) return;
            label.textContent = 'Salin Ringkasan Pesanan';
          }, 1800);
        }
      } else {
        window.TLUI.toast('Gagal menyalin otomatis. Salin detail produk secara manual dari halaman ini.', 'danger');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Wiring
     ------------------------------------------------------------------------ */

  function bindCatalog() {
    if (els.search) {
      els.search.addEventListener('input', function () {
        state.query = els.search.value.trim().toLowerCase();
        renderCatalog();
      });
    }

    if (els.sort) {
      els.sort.addEventListener('change', function () {
        state.sort = els.sort.value;
        renderCatalog();
      });
    }

    if (els.chips) {
      els.chips.addEventListener('click', function (event) {
        var chip = event.target && event.target.closest ? event.target.closest('[data-category]') : null;
        if (!chip) return;
        state.category = chip.getAttribute('data-category') || '';
        renderCatalog();
      });
    }

    if (els.grid) {
      els.grid.addEventListener('click', function (event) {
        var trigger = event.target && event.target.closest ? event.target.closest('[data-open-product]') : null;
        if (!trigger) return;
        openModal(trigger.getAttribute('data-open-product'));
      });
    }

    if (els.empty) {
      els.empty.addEventListener('click', function (event) {
        if (!event.target || !event.target.closest || !event.target.closest('[data-reset-filters]')) return;
        state.query = '';
        state.category = '';
        state.sort = 'curated';
        if (els.search) els.search.value = '';
        if (els.sort) els.sort.value = 'curated';
        renderCatalog();
      });
    }
  }

  function bindModal() {
    if (!els.modal) return;

    els.modal.addEventListener('click', function (event) {
      if (event.target === els.modal) {
        closeModal();
        return;
      }
      var target = event.target;
      var closeBtn = target && target.closest ? target.closest('[data-modal-close]') : null;
      if (closeBtn) {
        closeModal();
        return;
      }
      var orderBtn = target && target.closest ? target.closest('[data-order-product]') : null;
      if (orderBtn) handleOrder(orderBtn);
    });

    els.modal.addEventListener('close', clearModal);
  }

  function openFromQuery() {
    if (!els.modal) return;
    var id = null;
    try {
      id = new URLSearchParams(window.location.search).get('produk');
    } catch (err) {
      id = null;
    }
    if (!id) return;
    var product = findProduct(id);
    if (product && isPublic(product)) openModal(product.id);
  }

  function init() {
    homeGrid = document.getElementById('homeProducts');

    els.search = document.getElementById('catalogSearch');
    els.sort = document.getElementById('catalogSort');
    els.chips = document.getElementById('categoryChips');
    els.count = document.getElementById('catalogCount');
    els.grid = document.getElementById('catalogGrid');
    els.empty = document.getElementById('catalogEmpty');
    els.modal = document.getElementById('productModal');
    els.panel = document.getElementById('productModalPanel');

    if (!homeGrid && !els.grid) return;

    bindCatalog();
    bindModal();
    refresh();
    openFromQuery();

    window.addEventListener('storage', function (event) {
      if (event.key === null || event.key === window.TLStore.KEYS.products) refresh();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
