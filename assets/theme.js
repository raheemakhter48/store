(function () {
  'use strict';

  const config = window.ThemeConfig || {
    moneyFormat: '${{amount}}',
    cartDrawerEnabled: true,
    freeShippingThreshold: 15000,
    routes: {
      cartUrl: '/cart',
      cartAddUrl: '/cart/add',
      cartChangeUrl: '/cart/change'
    },
    strings: {}
  };

  function formatMoney(cents) {
    const value = (Number(cents || 0) / 100).toFixed(2);
    const fmt = config.moneyFormat || '${{amount}}';
    return fmt
      .replace('{{amount_no_decimals}}', Math.round(Number(cents || 0) / 100).toLocaleString())
      .replace('{{amount_with_comma_separator}}', value.replace('.', ','))
      .replace('{{amount}}', value);
  }

  function showToast(message) {
    const toast = document.getElementById('ThemeToast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  function toggleOverlay(el, open) {
    if (!el) return;
    el.classList.toggle('is-open', open);
    el.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
  }

  /* Mobile Nav */
  const mobileNav = document.getElementById('MobileNav');
  document.querySelectorAll('[data-open-menu]').forEach((btn) => {
    btn.addEventListener('click', () => toggleOverlay(mobileNav, true));
  });
  document.querySelectorAll('[data-close-menu]').forEach((btn) => {
    btn.addEventListener('click', () => toggleOverlay(mobileNav, false));
  });

  /* Search Overlay */
  const searchOverlay = document.getElementById('SearchOverlay');
  document.querySelectorAll('[data-open-search]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleOverlay(searchOverlay, true);
      const input = searchOverlay && searchOverlay.querySelector('input[type="search"]');
      if (input) setTimeout(() => input.focus(), 120);
    });
  });
  document.querySelectorAll('[data-close-search]').forEach((btn) => {
    btn.addEventListener('click', () => toggleOverlay(searchOverlay, false));
  });

  /* Cart Drawer */
  const cartDrawer = document.getElementById('CartDrawer');

  function updateCartBadges(count) {
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = count > 0 ? String(count) : '';
      el.setAttribute('data-count', String(count));
      el.classList.remove('is-pop');
      if (count > 0) {
        void el.offsetWidth;
        el.classList.add('is-pop');
      }
    });
  }

  function renderCartDrawer(cart) {
    updateCartBadges(cart.item_count);
    if (!cartDrawer) return;

    const body = cartDrawer.querySelector('[data-cart-body]');
    const subtotalEl = cartDrawer.querySelector('[data-cart-subtotal]');
    const footerEl = cartDrawer.querySelector('[data-cart-footer]');
    const shippingText = cartDrawer.querySelector('[data-shipping-text]');
    const shippingFill = cartDrawer.querySelector('[data-shipping-fill]');

    if (subtotalEl) subtotalEl.textContent = formatMoney(cart.total_price);
    if (footerEl) footerEl.style.display = cart.item_count > 0 ? 'block' : 'none';

    if (shippingText && shippingFill && config.freeShippingThreshold > 0) {
      const remaining = Math.max(0, config.freeShippingThreshold - cart.total_price);
      const pct = Math.min(100, (cart.total_price / config.freeShippingThreshold) * 100);
      shippingFill.style.width = pct + '%';
      if (remaining === 0) {
        shippingText.textContent = config.strings.freeShippingUnlocked || 'Free shipping unlocked!';
      } else {
        const tpl = config.strings.freeShippingRemaining || 'Add __AMOUNT__ more for free shipping.';
        shippingText.textContent = tpl.replace('__AMOUNT__', formatMoney(remaining));
      }
    }

    if (!body) return;
    if (!cart.items || cart.items.length === 0) {
      body.innerHTML = `<div class="cart-drawer__empty"><p>${config.strings.emptyCart || 'Your bag is currently empty.'}</p></div>`;
      return;
    }

    body.innerHTML = cart.items
      .map((item) => {
        const img = item.image
          ? `<img class="cart-item__img" src="${item.image}" alt="${item.title.replace(/"/g, '&quot;')}" loading="lazy">`
          : `<div class="cart-item__img"></div>`;
        const variant = item.variant_title && item.variant_title !== 'Default Title'
          ? `<div class="cart-item__variant">${item.variant_title}</div>`
          : '';
        return `
          <div class="cart-item" data-key="${item.key}">
            ${img}
            <div>
              <a href="${item.url}" class="cart-item__title">${item.product_title}</a>
              ${variant}
              <div class="cart-item__bottom">
                <div class="qty-stepper">
                  <button type="button" data-qty-change="${item.quantity - 1}" data-item-key="${item.key}" aria-label="Decrease quantity">−</button>
                  <span>${item.quantity}</span>
                  <button type="button" data-qty-change="${item.quantity + 1}" data-item-key="${item.key}" aria-label="Increase quantity">+</button>
                </div>
                <span>${formatMoney(item.final_line_price)}</span>
              </div>
              <button type="button" class="cart-item__remove" data-qty-change="0" data-item-key="${item.key}">${config.strings.remove || 'Remove'}</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function fetchCart() {
    const res = await fetch('/cart.js', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const cart = await res.json();
    renderCartDrawer(cart);
    return cart;
  }

  async function changeCartItem(key, quantity) {
    try {
      const res = await fetch('/cart/change.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: key, quantity: Math.max(0, Number(quantity)) })
      });
      if (!res.ok) throw new Error('Unable to update bag');
      const cart = await res.json();
      renderCartDrawer(cart);
    } catch (err) {
      showToast('Could not update bag. Please try again.');
    }
  }

  async function addToCart(variantId, quantity) {
    try {
      const res = await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: Number(variantId), quantity: Number(quantity || 1) })
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.description || 'Could not add item');
      }
      await fetchCart();
      if (config.cartDrawerEnabled && cartDrawer) {
        toggleOverlay(cartDrawer, true);
      } else {
        showToast('Added to your bag');
      }
    } catch (err) {
      showToast(err.message || 'Could not add item');
    }
  }

  document.querySelectorAll('[data-open-cart]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (!config.cartDrawerEnabled || !cartDrawer) return;
      e.preventDefault();
      if (getDemoCart().length > 0) {
        renderDemoCartInDrawer();
      } else {
        fetchCart();
      }
      toggleOverlay(cartDrawer, true);
    });
  });

  document.querySelectorAll('[data-close-cart]').forEach((btn) => {
    btn.addEventListener('click', () => toggleOverlay(cartDrawer, false));
  });

  if (cartDrawer) {
    cartDrawer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-qty-change]');
      if (!btn) return;
      changeCartItem(btn.dataset.itemKey, btn.dataset.qtyChange);
    });
  }

  /* Quick Add Buttons */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-quick-add]');
    if (!btn) return;
    e.preventDefault();
    addToCart(btn.dataset.variantId, 1);
  });

  /* Product Page Form, Variants & Gallery */
  const productForm = document.querySelector('[data-product-form]');
  if (productForm) {
    const variantsEl = productForm.querySelector('[data-product-variants]');
    const variants = variantsEl ? JSON.parse(variantsEl.textContent) : [];
    const variantInput = productForm.querySelector('input[name="id"]');
    const priceEl = document.querySelector('[data-product-price]');
    const compareEl = document.querySelector('[data-product-compare]');
    const submitBtn = productForm.querySelector('[data-add-btn]');
    const selectedOptions = {};

    productForm.querySelectorAll('[data-option-group]').forEach((group) => {
      const idx = Number(group.dataset.optionIndex);
      const active = group.querySelector('.option-pill.is-selected');
      if (active) selectedOptions[idx] = active.dataset.value;

      group.addEventListener('click', (e) => {
        const pill = e.target.closest('.option-pill');
        if (!pill) return;
        group.querySelectorAll('.option-pill').forEach((p) => p.classList.remove('is-selected'));
        pill.classList.add('is-selected');
        selectedOptions[idx] = pill.dataset.value;

        const match = variants.find((v) =>
          v.options.every((opt, i) => selectedOptions[i] === opt)
        );
        if (match && variantInput) {
          variantInput.value = match.id;
          if (priceEl) priceEl.textContent = formatMoney(match.price);
          if (compareEl) {
            if (match.compare_at_price && match.compare_at_price > match.price) {
              compareEl.textContent = formatMoney(match.compare_at_price);
              compareEl.style.display = 'inline';
            } else {
              compareEl.style.display = 'none';
            }
          }
          if (submitBtn) {
            submitBtn.disabled = !match.available;
            submitBtn.textContent = match.available
              ? (config.strings.addToCart || 'Add to Bag')
              : (config.strings.soldOut || 'Sold Out');
          }
        } else if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = config.strings.unavailable || 'Unavailable';
        }
      });
    });

    const qtyInput = productForm.querySelector('input[name="quantity"]');
    productForm.querySelectorAll('[data-qty-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!qtyInput) return;
        const next = Math.max(1, Number(qtyInput.value || 1) + Number(btn.dataset.qtyStep));
        qtyInput.value = String(next);
      });
    });

    productForm.addEventListener('submit', (e) => {
      if (!config.cartDrawerEnabled || !cartDrawer) return;
      e.preventDefault();
      const id = variantInput ? variantInput.value : '';
      const qty = qtyInput ? qtyInput.value : 1;
      if (id) addToCart(id, qty);
    });
  }

  /* Gallery Thumbnails */
  const mainImg = document.querySelector('[data-gallery-main]');
  document.querySelectorAll('[data-gallery-thumb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!mainImg) return;
      mainImg.src = btn.dataset.src;
      document.querySelectorAll('[data-gallery-thumb]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });

  /* Accordions */
  document.querySelectorAll('.accordion-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.accordion-item');
      if (item) item.classList.toggle('is-open');
    });
  });

  /* Collection Sort */
  const sortSelect = document.querySelector('[data-collection-sort]');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('sort_by', sortSelect.value);
      window.location.href = url.toString();
    });
  }

  /* Mock Catalog Filter Pills */
  const mockFilterWrap = document.querySelector('[data-mock-filters]');
  const mockGrid = document.querySelector('[data-mock-grid]');
  const mockCountEl = document.querySelector('[data-mock-count]');
  if (mockFilterWrap && mockGrid) {
    mockFilterWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      const filter = btn.dataset.filter;
      mockFilterWrap.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('is-active'));
      btn.classList.add('is-active');
      let shown = 0;
      mockGrid.querySelectorAll('[data-mock-card]').forEach((card) => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.style.display = match ? '' : 'none';
        if (match) shown++;
      });
      if (mockCountEl) mockCountEl.textContent = `${shown} ${shown === 1 ? 'item' : 'items'}`;
    });
  }

  /* Quick View Modal + Local Demo Bag (when no Shopify Admin products imported yet) */
  const qvModal = document.getElementById('QuickViewModal');
  const DEMO_CART_KEY = 'vestis_demo_cart_v1';
  let activeQvItem = null;
  let activeQvSize = 'M';

  function getDemoCart() {
    try {
      return JSON.parse(sessionStorage.getItem(DEMO_CART_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveDemoCart(items) {
    try {
      sessionStorage.setItem(DEMO_CART_KEY, JSON.stringify(items));
    } catch (e) {}
  }

  function renderDemoCartInDrawer() {
    const items = getDemoCart();
    if (!items.length || !cartDrawer) return false;
    const totalCount = items.reduce((s, it) => s + it.quantity, 0);
    const totalCents = items.reduce((s, it) => s + it.cents * it.quantity, 0);
    updateCartBadges(totalCount);

    const body = cartDrawer.querySelector('[data-cart-body]');
    const subtotalEl = cartDrawer.querySelector('[data-cart-subtotal]');
    const footerEl = cartDrawer.querySelector('[data-cart-footer]');
    const shippingText = cartDrawer.querySelector('[data-shipping-text]');
    const shippingFill = cartDrawer.querySelector('[data-shipping-fill]');

    if (subtotalEl) subtotalEl.textContent = formatMoney(totalCents);
    if (footerEl) footerEl.style.display = 'block';
    if (shippingText && shippingFill && config.freeShippingThreshold > 0) {
      const remaining = Math.max(0, config.freeShippingThreshold - totalCents);
      const pct = Math.min(100, (totalCents / config.freeShippingThreshold) * 100);
      shippingFill.style.width = pct + '%';
      shippingText.textContent = remaining === 0
        ? (config.strings.freeShippingUnlocked || 'Free shipping unlocked!')
        : (config.strings.freeShippingRemaining || 'Add __AMOUNT__ more for free shipping.').replace('__AMOUNT__', formatMoney(remaining));
    }

    if (body) {
      body.innerHTML = items.map((item) => `
        <div class="cart-item">
          <img class="cart-item__img" src="${item.image}" alt="${item.title.replace(/"/g, '&quot;')}">
          <div>
            <div class="cart-item__title">${item.title}</div>
            <div class="cart-item__variant">Size: ${item.size} (Preview)</div>
            <div class="cart-item__bottom">
              <div class="qty-stepper">
                <button type="button" data-demo-qty="${item.quantity - 1}" data-demo-key="${item.key}" aria-label="Decrease">−</button>
                <span>${item.quantity}</span>
                <button type="button" data-demo-qty="${item.quantity + 1}" data-demo-key="${item.key}" aria-label="Increase">+</button>
              </div>
              <span>${formatMoney(item.cents * item.quantity)}</span>
            </div>
            <button type="button" class="cart-item__remove" data-demo-qty="0" data-demo-key="${item.key}">Remove</button>
          </div>
        </div>
      `).join('');
    }
    return true;
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-quick-view]');
    if (!trigger || !qvModal) return;
    e.preventDefault();

    const sizes = (trigger.dataset.qvSizes || 'S,M,L,XL').split(',');
    activeQvSize = sizes[1] || sizes[0];
    activeQvItem = {
      id: trigger.dataset.qvId,
      title: trigger.dataset.qvTitle,
      category: trigger.dataset.qvCategory,
      price: trigger.dataset.qvPrice,
      cents: Number(trigger.dataset.qvCents || 0),
      compare: trigger.dataset.qvCompare || '',
      image: trigger.dataset.qvImage,
      desc: trigger.dataset.qvDesc
    };

    qvModal.querySelector('[data-qv-image]').src = activeQvItem.image;
    qvModal.querySelector('[data-qv-image]').alt = activeQvItem.title;
    qvModal.querySelector('[data-qv-category]').textContent = activeQvItem.category;
    qvModal.querySelector('[data-qv-title]').textContent = activeQvItem.title;
    const qvPrice = qvModal.querySelector('[data-qv-price]');
    const qvCompare = qvModal.querySelector('[data-qv-compare]');
    qvPrice.textContent = activeQvItem.price;
    qvPrice.classList.toggle('price--sale', Boolean(activeQvItem.compare));
    if (activeQvItem.compare) {
      qvCompare.textContent = activeQvItem.compare;
      qvCompare.style.display = 'inline';
    } else {
      qvCompare.style.display = 'none';
    }
    qvModal.querySelector('[data-qv-desc]').textContent = activeQvItem.desc;

    const sizesWrap = qvModal.querySelector('[data-qv-sizes]');
    sizesWrap.innerHTML = sizes
      .map((s) => `<button type="button" class="option-pill ${s === activeQvSize ? 'is-selected' : ''}" data-qv-size="${s}">${s}</button>`)
      .join('');

    toggleOverlay(qvModal, true);
  });

  if (qvModal) {
    qvModal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close-qv]')) {
        toggleOverlay(qvModal, false);
        return;
      }
      const sizeBtn = e.target.closest('[data-qv-size]');
      if (sizeBtn) {
        qvModal.querySelectorAll('[data-qv-size]').forEach((b) => b.classList.remove('is-selected'));
        sizeBtn.classList.add('is-selected');
        activeQvSize = sizeBtn.dataset.qvSize;
        return;
      }
      if (e.target.closest('[data-qv-add]') && activeQvItem) {
        const addBtn = e.target.closest('[data-qv-add]');
        const key = `${activeQvItem.id}_${activeQvSize}`;
        const items = getDemoCart();
        const existing = items.find((it) => it.key === key);
        if (existing) existing.quantity += 1;
        else items.push({ ...activeQvItem, key, size: activeQvSize, quantity: 1 });
        saveDemoCart(items);
        if (addBtn) {
          addBtn.textContent = 'Added ✓';
        }
        renderDemoCartInDrawer();
        setTimeout(() => {
          toggleOverlay(qvModal, false);
          if (addBtn) addBtn.textContent = 'Add to Bag';
          if (cartDrawer) toggleOverlay(cartDrawer, true);
        }, 280);
        showToast(`${activeQvItem.title} (${activeQvSize}) added to bag`);
      }
    });
  }

  if (cartDrawer) {
    cartDrawer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-demo-qty]');
      if (!btn) return;
      const key = btn.dataset.demoKey;
      const nextQty = Number(btn.dataset.demoQty);
      let items = getDemoCart();
      if (nextQty <= 0) {
        items = items.filter((it) => it.key !== key);
      } else {
        const target = items.find((it) => it.key === key);
        if (target) target.quantity = nextQty;
      }
      saveDemoCart(items);
      if (items.length) renderDemoCartInDrawer();
      else fetchCart();
    });
  }

  /* Restore demo bag badge on load if any */
  if (getDemoCart().length > 0) {
    renderDemoCartInDrawer();
  }

  /* Scroll Reveal Animations */
  const revealTargets = document.querySelectorAll(
    '.section-head, .product-card, .collection-card, .split, .lookbook-item, .testimonial-card, .features-bar__item, .newsletter, .promo-banner__content'
  );
  if (revealTargets.length > 0 && 'IntersectionObserver' in window) {
    revealTargets.forEach((el, idx) => {
      el.classList.add('reveal');
      const stagger = (idx % 4) * 70;
      el.style.setProperty('--reveal-delay', `${stagger}ms`);
    });
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.02, rootMargin: '0px 0px 40px 0px' }
    );
    revealTargets.forEach((el) => observer.observe(el));
    /* Safety fallback: ensure nothing ever stays hidden */
    setTimeout(() => {
      revealTargets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 120) el.classList.add('is-visible');
      });
    }, 600);
  }

  /* ESC to close overlays */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      toggleOverlay(mobileNav, false);
      toggleOverlay(searchOverlay, false);
      toggleOverlay(cartDrawer, false);
      toggleOverlay(qvModal, false);
    }
  });
})();
