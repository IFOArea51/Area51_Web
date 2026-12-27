(() => {
  const SITE_CONFIG = window.SITE_CONFIG;
  if (!SITE_CONFIG) return;

  // ==========================================================================
  // 0. Polyfill condicional de Popover API (solo si el navegador no lo soporta)
  // ==========================================================================
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const polyfill = document.createElement('script');
    polyfill.src = 'https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js';
    polyfill.defer = true;
    document.head.append(polyfill);
  }

const buildWhatsAppUrl = (message) =>
  `https://wa.me/${SITE_CONFIG.business.whatsappNumber}?text=${encodeURIComponent(message)}`;

// ==========================================================================
// 1. Navegación Responsiva Adaptativa (Inline vs Popover nativo)
// ==========================================================================
function initResponsiveNavbar() {
  const header = document.getElementById('site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  if (!header || !inner || !menu) return;

  let lastCollapsedWidth = 0;

  const updateNavLayout = () => {
    const isCurrentlyWide = header.classList.contains('is-wide');
    const currentWidth = header.clientWidth;

    // Evitar thrashing cuando el contenedor encoge estando ya colapsado
    if (!isCurrentlyWide && currentWidth <= lastCollapsedWidth && lastCollapsedWidth > 0) {
      return;
    }

    const wasOpen = !isCurrentlyWide && menu.matches(':popover-open');
    header.classList.add('is-measuring');
    header.classList.add('is-wide');
    menu.removeAttribute('popover');

    const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

    if (fitsInline) {
      lastCollapsedWidth = 0;
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      lastCollapsedWidth = currentWidth;
      if (wasOpen) {
        try {
          menu.showPopover();
        } catch {
          // Ignorar si ya está abierto o sin soporte
        }
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  };

  const ro = new ResizeObserver(updateNavLayout);
  ro.observe(header);
  ro.observe(menu);
  updateNavLayout();

  // Cerrar popover al hacer clic en un enlace de ancla en vista compacta
  menu.addEventListener('click', (event) => {
    if (!header.classList.contains('is-wide') && event.target.closest('a, button')) {
      if (menu.matches(':popover-open')) {
        try {
          menu.hidePopover();
        } catch {
          // Fallback silencioso
        }
      }
    }
  });

  // Resaltar sección activa con aria-current="page"
  const navLinks = [...menu.querySelectorAll('a[href^="#"]')];
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  const setActiveNav = (id) => {
    for (const link of navLinks) {
      if (link.getAttribute('href') === `#${id}`) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  };

  if (sections.length) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveNav(visible.target.id);
      },
      { rootMargin: '-20% 0px -35% 0px', threshold: [0.05, 0.25, 0.5] }
    );

    sections.forEach((sec) => sectionObserver.observe(sec));

    window.addEventListener(
      'scroll',
      () => {
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40) {
          setActiveNav(sections[sections.length - 1].id);
        }
      },
      { passive: true }
    );
  }
}

// ==========================================================================
// 2. Estado en vivo (Abierto / Cerrado) y Tabla de Horarios (Hora Colombia)
// ==========================================================================
function formatHour(hour) {
  return `${hour % 12 || 12}:00 ${hour < 12 ? 'a. m.' : 'p. m.'}`;
}

function initLiveSchedule() {
  const pill = document.getElementById('live-status-pill');
  const statusText = document.getElementById('live-status-text');
  const scheduleList = document.getElementById('schedule-list');

  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SITE_CONFIG.business.timezone,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);

  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekdayPart = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  const minutePart = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const currentDayIndex = weekdayMap[weekdayPart] ?? 1;
  const currentDecimalHour = hourPart + minutePart / 60;

  const todaySlot = SITE_CONFIG.schedule.find((s) => s.dayIndex === currentDayIndex);

  if (pill && statusText && todaySlot) {
    const isOpen = currentDecimalHour >= todaySlot.open && currentDecimalHour < todaySlot.close;
    pill.dataset.state = isOpen ? 'open' : 'closed';

    if (isOpen) {
      statusText.textContent = `Abierto ahora · Hasta las ${formatHour(todaySlot.close)}`;
    } else if (currentDecimalHour < todaySlot.open) {
      statusText.textContent = `Abre hoy a ${todaySlot.open % 12 === 1 ? 'la' : 'las'} ${formatHour(todaySlot.open)}`;
    } else {
      const tomorrowIndex = (currentDayIndex + 1) % 7;
      const tomorrowSlot = SITE_CONFIG.schedule.find((s) => s.dayIndex === tomorrowIndex);
      statusText.textContent = `Cerrado ahora · Mañana ${formatHour(tomorrowSlot?.open ?? 8)}`;
    }
  }

  if (scheduleList) {
    scheduleList.innerHTML = '';
    for (const item of SITE_CONFIG.schedule) {
      const row = document.createElement('div');
      row.className = 'schedule-row' + (item.dayIndex === currentDayIndex ? ' is-today' : '');

      const dt = document.createElement('dt');
      dt.textContent = item.dayIndex === currentDayIndex ? `${item.day} (Hoy)` : item.day;

      const dd = document.createElement('dd');
      dd.textContent = item.label;

      row.append(dt, dd);
      scheduleList.append(row);
    }
  }
}

// ==========================================================================
// 3. Catálogo Informativo Filtrable
// ==========================================================================
function initCatalog() {
  const grid = document.getElementById('catalog-grid');
  const countEl = document.getElementById('catalog-count');
  const filterButtons = [...document.querySelectorAll('[data-filter]')];
  if (!grid) return;

  const renderItems = (category) => {
    const filtered =
      category === 'all'
        ? SITE_CONFIG.catalog
        : SITE_CONFIG.catalog.filter((item) => item.category === category);

    grid.innerHTML = '';

    for (const item of filtered) {
      const card = document.createElement('article');
      card.className = 'catalog-card';

      const head = document.createElement('div');
      head.className = 'catalog-card-head';

      const badge = document.createElement('span');
      badge.className = 'catalog-badge';
      badge.textContent = item.tag;

      const code = document.createElement('span');
      code.className = 'mono-meta';
      code.textContent = item.code ?? '';

      head.append(badge, code);

      const title = document.createElement('h3');
      title.textContent = item.title;

      const summary = document.createElement('p');
      summary.textContent = item.summary;

      const specList = document.createElement('ul');
      specList.className = 'spec-list';
      for (const spec of item.specs) {
        const li = document.createElement('li');
        li.textContent = spec;
        specList.append(li);
      }

      const actions = document.createElement('div');
      actions.className = 'catalog-card-actions';

      const askBtn = document.createElement('button');
      askBtn.type = 'button';
      askBtn.className = 'text-action';
      askBtn.dataset.openDiagnostic = '';
      askBtn.dataset.service = item.title;
      askBtn.innerHTML = `${item.ctaText} <span aria-hidden="true">→</span>`;

      const waLink = document.createElement('a');
      waLink.className = 'inline-link';
      waLink.href = buildWhatsAppUrl(
        `Hola Ingeniería Area51, quiero información sobre: ${item.title}.`
      );
      waLink.target = '_blank';
      waLink.rel = 'noopener noreferrer';
      waLink.textContent = 'WhatsApp';

      actions.append(askBtn, waLink);
      card.append(head, title, summary, specList, actions);
      grid.append(card);
    }

    if (countEl) {
      countEl.textContent =
        filtered.length === 1
          ? 'Mostrando 1 solución'
          : `Mostrando ${filtered.length} opciones`;
    }
  };

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter || 'all';
      filterButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderItems(filter);
    });
  });

  renderItems('all');
}

// ==========================================================================
// 3B. Galería de Trabajos Filtrable + Visor Lightbox Nativo <dialog>
// ==========================================================================
function initGalleryAndLightbox() {
  const grid = document.getElementById('gallery-grid');
  const countEl = document.getElementById('gallery-count');
  const filterButtons = [...document.querySelectorAll('[data-gallery-filter]')];
  const lightbox = document.getElementById('gallery-lightbox');
  if (!grid || !SITE_CONFIG.gallery?.length) return;

  const lbImg = document.getElementById('lightbox-image');
  const lbMeta = document.getElementById('lightbox-meta');
  const lbTitle = document.getElementById('lightbox-title');
  const lbShows = document.getElementById('lightbox-shows');
  const lbWhy = document.getElementById('lightbox-why');
  const lbCounter = document.getElementById('lightbox-counter');
  const lbPrev = document.getElementById('lightbox-prev');
  const lbNext = document.getElementById('lightbox-next');
  const lbQuoteBtn = document.getElementById('lightbox-quote-btn');
  const lbWaLink = document.getElementById('lightbox-wa-link');

  let currentItems = [...SITE_CONFIG.gallery];
  let activeIndex = 0;

  const updateLightboxContent = (index) => {
    if (!currentItems.length) return;
    activeIndex = (index + currentItems.length) % currentItems.length;
    const item = currentItems[activeIndex];

    if (lbImg) {
      lbImg.src = item.image;
      lbImg.alt = item.alt;
    }
    if (lbMeta) lbMeta.textContent = `${item.code} · ${item.categoryLabel.toUpperCase()}`;
    if (lbTitle) lbTitle.textContent = item.title;
    if (lbShows) lbShows.textContent = item.shows;
    if (lbWhy) lbWhy.textContent = item.why;
    if (lbCounter) {
      const cur = String(activeIndex + 1).padStart(2, '0');
      const tot = String(currentItems.length).padStart(2, '0');
      lbCounter.textContent = `${cur} / ${tot}`;
    }
    if (lbQuoteBtn) {
      lbQuoteBtn.dataset.service = item.serviceQuery;
    }
    if (lbWaLink) {
      lbWaLink.href = buildWhatsAppUrl(
        `Hola Ingeniería Area51, vi "${item.title}" en su galería y quiero consultar por algo similar.`
      );
    }
  };

  const openLightboxAt = (index) => {
    if (!lightbox) return;
    updateLightboxContent(index);
    lightbox.removeAttribute('data-closing');
    lightbox.showModal();
  };

  const renderGallery = (category) => {
    currentItems =
      category === 'all'
        ? [...SITE_CONFIG.gallery]
        : SITE_CONFIG.gallery.filter((item) => item.category === category);

    grid.innerHTML = '';

    currentItems.forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'gallery-card';

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'gallery-trigger';
      trigger.setAttribute('aria-label', `Ver detalle de ${item.title}`);
      trigger.addEventListener('click', () => openLightboxAt(idx));

      const media = document.createElement('div');
      media.className = 'gallery-media';

      const img = document.createElement('img');
      img.src = item.image;
      img.alt = item.alt;
      img.width = 1152;
      img.height = 864;
      img.loading = 'lazy';

      const badges = document.createElement('div');
      badges.className = 'gallery-media-badges';
      badges.setAttribute('aria-hidden', 'true');

      const code = document.createElement('span');
      code.className = 'hud-code';
      code.textContent = item.code;

      const zoom = document.createElement('span');
      zoom.className = 'gallery-zoom-pill';
      zoom.textContent = 'Ver ficha +';

      badges.append(code, zoom);
      media.append(img, badges);

      const body = document.createElement('div');
      body.className = 'gallery-body';

      const cat = document.createElement('span');
      cat.className = 'gallery-cat';
      cat.textContent = item.categoryLabel;

      const h3 = document.createElement('h3');
      h3.textContent = item.title;

      const desc = document.createElement('p');
      desc.textContent = item.shortDesc;

      body.append(cat, h3, desc);
      trigger.append(media, body);
      card.append(trigger);
      grid.append(card);
    });

    if (countEl) {
      countEl.textContent =
        currentItems.length === 1
          ? 'Mostrando 1 trabajo'
          : `Mostrando ${currentItems.length} trabajos`;
    }
  };

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.galleryFilter || 'all';
      filterButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderGallery(filter);
    });
  });

  if (lightbox) {
    lightbox.querySelectorAll('[data-close-lightbox]').forEach((btn) => {
      btn.addEventListener('click', () => closeTopLayerDialog(lightbox));
    });

    lbPrev?.addEventListener('click', () => updateLightboxContent(activeIndex - 1));
    lbNext?.addEventListener('click', () => updateLightboxContent(activeIndex + 1));

    lbQuoteBtn?.addEventListener('click', async () => {
      const svc = lbQuoteBtn.dataset.service || 'Trabajo de taller';
      await closeTopLayerDialog(lightbox);
      const diagDialog = document.getElementById('diagnostico-dialog');
      const svcInput = document.getElementById('dialog-service');
      if (svcInput) svcInput.value = svc;
      if (diagDialog) {
        diagDialog.removeAttribute('data-closing');
        diagDialog.showModal();
      }
    });

    lightbox.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        updateLightboxContent(activeIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        updateLightboxContent(activeIndex + 1);
      }
    });

    lightbox.addEventListener('cancel', (event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeTopLayerDialog(lightbox);
      }
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = lightbox.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      let pressedOutside = false;
      lightbox.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      lightbox.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) closeTopLayerDialog(lightbox);
      });
    }

    lightbox.addEventListener('close', () => {
      lightbox.returnValue = '';
    });
  }

  renderGallery('all');
}

// ==========================================================================
// 4. Acordeón FAQ: Botón Expandir / Contraer todo (con fallback de command)
// ==========================================================================
function initAccordionControls() {
  const toggleAll = (accordion, button) => {
    const expand = button.getAttribute('aria-expanded') !== 'true';
    for (const details of accordion.querySelectorAll(':scope > details')) {
      details.open = expand;
    }
  };

  document.addEventListener(
    'command',
    (event) => {
      if (event.command !== '--toggle-all') return;
      toggleAll(event.target, event.source);
    },
    { capture: true }
  );

  // Fallback si el navegador no soporta Invoker Commands
  if (!Object.hasOwn(HTMLButtonElement.prototype, 'commandForElement')) {
    document.querySelectorAll('[command="--toggle-all"]').forEach((button) => {
      button.addEventListener('click', () => {
        const targetId = button.getAttribute('commandfor');
        const target = targetId ? document.getElementById(targetId) : null;
        if (target) toggleAll(target, button);
      });
    });
  }

  document.addEventListener(
    'toggle',
    (event) => {
      if (!event.target.matches('.accordion > details')) return;
      const accordion = event.target.parentElement;
      const button = document.querySelector(`[commandfor="${accordion.id}"][command="--toggle-all"]`);
      if (!button) return;

      const items = [...accordion.querySelectorAll(':scope > details')];
      button.setAttribute('aria-expanded', String(items.every((d) => d.open)));
    },
    { capture: true }
  );
}

// ==========================================================================
// 5. Modal Nativo <dialog> con animación top-layer y fallbacks cross-browser
// ==========================================================================
let cachedDisplayTransitionSupport;
function canTransitionDisplay() {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayerDialog(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function initDiagnosticDialog() {
  const dialog = document.getElementById('diagnostico-dialog');
  const serviceInput = document.getElementById('dialog-service');
  const form = document.getElementById('dialog-form');
  if (!dialog || !form) return;

  // Abrir desde cualquier trigger dinámico (incluso tarjetas generadas)
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-open-diagnostic]');
    if (!trigger) return;

    const service = trigger.dataset.service || 'Diagnóstico general';
    if (serviceInput) serviceInput.value = service;
    dialog.removeAttribute('data-closing');
    dialog.showModal();
  });

  dialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => closeTopLayerDialog(dialog));
  });

  // Interceptar Esc para animar salida en navegadores sin overlay/display transition
  dialog.addEventListener('cancel', (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      closeTopLayerDialog(dialog);
    }
  });

  // Fallback para light-dismiss (closedby="any") en navegadores que aún no lo soportan
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) closeTopLayerDialog(dialog);
    });
  }

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.checkValidity()) {
      const fields = [...form.querySelectorAll('input, textarea')];
      let firstInvalid = null;
      for (const field of fields) {
        if (!field.checkValidity()) {
          field.classList.add('user-invalid-fallback');
          field.dispatchEvent(new Event('invalid', { bubbles: false }));
          if (!firstInvalid) firstInvalid = field;
        }
      }
      firstInvalid?.focus();
      return;
    }

    const data = new FormData(form);
    const service = String(data.get('service') || '').trim();
    const name = String(data.get('name') || '').trim();
    const device = String(data.get('device') || '').trim();

    const msg = [
      `Hola Ingeniería Area51, soy ${name}.`,
      `• Servicio/Consulta: ${service}`,
      `• Equipo o detalle: ${device}`,
      `Enviado desde la web informativa de Ingeniería Area51.`,
    ].join('\n');

    window.open(buildWhatsAppUrl(msg), '_blank', 'noopener,noreferrer');
    form.reset();
    closeTopLayerDialog(dialog);
  });
}

// ==========================================================================
// 6. Validación Accesible Post-Interacción (:user-invalid + ARIA live sync)
// ==========================================================================
function initAccessibleValidation() {
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.className = 'visually-hidden';
  document.body.append(announcer);

  let announceTimer;
  let announcedField;

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 500);
  };

  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const dirtyState = new WeakMap();

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea') || el.type === 'radio') return;

    let invalid = false;
    if (supportsUserInvalid) {
      invalid = el.matches(':user-invalid') || (el.classList.contains('user-invalid-fallback') && !el.validity.valid);
      if (el.validity.valid) {
        el.classList.remove('user-invalid-fallback');
      }
    } else {
      const state = dirtyState.get(el);
      invalid = Boolean(state?.hasBlurred && state?.hasInteracted && !el.validity.valid);
      el.classList.toggle('user-invalid-fallback', invalid);
      el.classList.toggle(
        'user-valid-fallback',
        Boolean(state?.hasBlurred && state?.hasInteracted && el.validity.valid)
      );
    }

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  document.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

  document.addEventListener(
    'blur',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
        const s = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        s.hasBlurred = true;
        dirtyState.set(el, s);
      }
      syncAria(el, true);
    },
    true
  );

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.matches?.('input, select, textarea')) {
      const s = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      s.hasInteracted = true;
      dirtyState.set(el, s);
    }
    if (el.hasAttribute?.('aria-invalid')) syncAria(el);
  });

  document.addEventListener(
    'invalid',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid) {
        dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
      }
      announced.add(el);
      syncAria(el);
    },
    true
  );

  document.addEventListener(
    'reset',
    (e) => {
      setTimeout(() => {
        [...e.target.elements].forEach((el) => {
          dirtyState.delete(el);
          el.classList?.remove('user-invalid-fallback', 'user-valid-fallback');
          syncAria(el);
        });
      });
    },
    true
  );
}

// ==========================================================================
// 7. Formulario principal de contacto -> WhatsApp estructurado
// ==========================================================================
function initContactForm() {
  const form = document.getElementById('contact-form');
  const status = document.getElementById('contact-form-status');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    if (!form.checkValidity()) {
      const fields = [...form.querySelectorAll('input, textarea')];
      let firstInvalid = null;
      for (const field of fields) {
        if (!field.checkValidity()) {
          field.classList.add('user-invalid-fallback');
          field.dispatchEvent(new Event('invalid', { bubbles: false }));
          if (!firstInvalid) firstInvalid = field;
        }
      }
      firstInvalid?.focus();
      if (status) {
        status.textContent = '';
      }
      return;
    }

    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const service = String(data.get('service') || '').trim();
    const details = String(data.get('details') || '').trim();

    const msg = [
      `Hola Ingeniería Area51 (Ing. Fredy Ortiz),`,
      `• Nombre: ${name}`,
      `• Contacto: ${phone}`,
      `• Área de interés: ${service}`,
      `• Detalle: ${details}`,
    ].join('\n');

    window.open(buildWhatsAppUrl(msg), '_blank', 'noopener,noreferrer');

    if (status) {
      status.textContent =
        '¡Listo! Abrimos tu consulta en WhatsApp. Si no se abrió una pestaña, verifica el bloqueador emergente o escríbenos al 310 383 9770.';
    }
    form.reset();
  });
}

// ==========================================================================
// 8. Copiar al portapapeles, Spotlight sutil y Fallback Scroll Reveal
// ==========================================================================
function initEnhancements() {
  // Año dinámico
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Copiar dirección / teléfono
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const original = btn.textContent;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = '¡Copiado!';
        setTimeout(() => {
          btn.textContent = original;
        }, 1800);
      } catch {
        btn.textContent = btn.dataset.copy;
      }
    });
  });

  // Spotlight sutil en tarjetas Bento (solo puntero fino + sin reduced-motion)
  const allowMotion = matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (allowMotion && finePointer) {
    document.querySelectorAll('[data-spotlight]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--pointer-x', `${e.clientX - rect.left}px`);
        card.style.setProperty('--pointer-y', `${e.clientY - rect.top}px`);
      });
    });
  }

  // Fallback IntersectionObserver para scroll reveal si el navegador no soporta CSS view()
  if (
    allowMotion &&
    !CSS.supports('(animation-timeline: view()) and (animation-range: entry)')
  ) {
    const items = document.querySelectorAll('.reveal-item');
    items.forEach((el) => el.classList.add('reveal-fallback-hidden'));

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('reveal-fallback-hidden');
            entry.target.classList.add('reveal-fallback-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    items.forEach((el) => observer.observe(el));
  }
}

  initResponsiveNavbar();
  initLiveSchedule();
  initCatalog();
  initGalleryAndLightbox();
  initAccordionControls();
  initDiagnosticDialog();
  initAccessibleValidation();
  initContactForm();
  initEnhancements();
})();
