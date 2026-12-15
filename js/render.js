import { SUPPORTED_LOCALES } from './config.js';

const AVATAR_FALLBACK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect fill='%2327292a' width='200' height='200' rx='23'/%3E%3Ccircle cx='100' cy='78' r='34' fill='%23666'/%3E%3Cpath d='M42 172c0-32 26-52 58-52s58 20 58 52' fill='%23666'/%3E%3C/svg%3E";

const ALLOWED_INLINE_TAGS = new Set(['EM', 'STRONG', 'B', 'I', 'A']);
const BLOCKED_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'IMG']);

const filterState = {
  query: '',
  filter: 'all',
};

let modalInitialized = false;
let currentSponsors = [];
let currentUi = {};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(url, fallback = '#') {
  const raw = String(url ?? '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return fallback;
}

function sanitizeNode(node, doc) {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const tag = node.tagName.toUpperCase();
  if (BLOCKED_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_INLINE_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    for (const child of node.childNodes) {
      const cleanChild = sanitizeNode(child, doc);
      if (cleanChild) frag.appendChild(cleanChild);
    }
    return frag;
  }

  const el = doc.createElement(tag.toLowerCase());
  if (tag === 'A') {
    el.setAttribute('href', sanitizeUrl(node.getAttribute('href')));
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  }

  for (const child of node.childNodes) {
    const cleanChild = sanitizeNode(child, doc);
    if (cleanChild) el.appendChild(cleanChild);
  }
  return el;
}

function renderSafeHtml(targetEl, html) {
  if (!targetEl) return;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(String(html ?? ''), 'text/html');
  const fragment = document.createDocumentFragment();

  for (const child of parsed.body.childNodes) {
    const clean = sanitizeNode(child, document);
    if (clean) fragment.appendChild(clean);
  }

  targetEl.replaceChildren(fragment);
}

function attachAvatarFallback(container) {
  container.querySelectorAll('img[data-avatar]').forEach(img => {
    img.addEventListener(
      'error',
      () => {
        if (img.src !== AVATAR_FALLBACK) {
          img.src = AVATAR_FALLBACK;
        }
      },
      { once: true }
    );
  });
}

function getSponsorTier(sponsor, ui) {
  const raw = String(sponsor?.tier || '').trim();
  return raw || ui?.defaultTier || 'Angel Sponsor';
}

function isSponsorActive(sponsor) {
  return sponsor?.active !== false;
}

function buildFilterOptions(list, ui) {
  const tiers = [];
  const seenTiers = new Set();
  let hasAlumni = false;

  for (const sponsor of list) {
    if (!isSponsorActive(sponsor)) hasAlumni = true;
    const tier = String(sponsor?.tier || '').trim();
    if (tier && !seenTiers.has(tier.toLowerCase())) {
      seenTiers.add(tier.toLowerCase());
      tiers.push(tier);
    }
  }

  const options = [{ id: 'all', label: ui?.filterAll || 'All' }];
  if (hasAlumni) {
    options.push({ id: 'status:active', label: ui?.filterActive || 'Active' });
    options.push({ id: 'status:alumni', label: ui?.filterAlumni || 'Alumni' });
  }
  for (const tier of tiers) {
    options.push({ id: `tier:${tier.toLowerCase()}`, label: tier });
  }
  return options;
}

function filterSponsors(list) {
  const query = filterState.query.trim().toLowerCase();
  const filter = filterState.filter;

  return list.filter(sponsor => {
    if (filter === 'status:active' && !isSponsorActive(sponsor)) return false;
    if (filter === 'status:alumni' && isSponsorActive(sponsor)) return false;
    if (filter.startsWith('tier:')) {
      const targetTier = filter.slice(5);
      if (String(sponsor?.tier || '').trim().toLowerCase() !== targetTier) return false;
    }

    if (!query) return true;
    const haystack = [sponsor.name, sponsor.username, sponsor.tier, sponsor.message]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

function initModal() {
  if (modalInitialized) return;
  const dialog = document.getElementById('sponsor-modal');
  if (!dialog) return;
  modalInitialized = true;

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, el) => {
      const rect = el.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', e => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', e => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });
}

export function openSponsorModal(sponsor, ui = currentUi) {
  const dialog = document.getElementById('sponsor-modal');
  if (!dialog || !sponsor) return;
  initModal();

  const tier = getSponsorTier(sponsor, ui);
  const active = isSponsorActive(sponsor);
  const statusLabel = active ? ui?.activeStatus || 'Active' : ui?.alumniStatus || 'Alumni';
  const sinceText = sponsor.since
    ? `<span class="modal-meta-chip"><i class="fa fa-calendar" aria-hidden="true"></i> ${escapeHtml(ui?.sinceLabel || 'Since')} ${escapeHtml(sponsor.since)}</span>`
    : '';
  const message = sponsor.message || ui?.defaultMessage || 'Thank you for supporting open-source projects.';
  const profileUrl = sanitizeUrl(sponsor.url);
  const avatarUrl = sanitizeUrl(sponsor.avatar, AVATAR_FALLBACK);

  dialog.innerHTML = `
    <div class="sponsor-modal-card">
      <form method="dialog" class="sponsor-modal-close-form">
        <button type="submit" class="sponsor-modal-close" aria-label="${escapeHtml(ui?.close || 'Close')}" autofocus>
          <i class="fa fa-times" aria-hidden="true"></i>
        </button>
      </form>
      <div class="sponsor-modal-header">
        <img data-avatar="true" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(sponsor.name)}" width="96" height="96">
        <div class="sponsor-modal-identity">
          <div class="sponsor-modal-badges">
            <span class="tier-badge">${escapeHtml(tier)}</span>
            <span class="status-badge ${active ? 'is-active' : 'is-alumni'}">${escapeHtml(statusLabel)}</span>
          </div>
          <h1 id="sponsor-modal-name">${escapeHtml(sponsor.name)}</h1>
          <p class="sponsor-modal-handle">@${escapeHtml(sponsor.username)}</p>
        </div>
      </div>
      <div class="sponsor-modal-meta">${sinceText}</div>
      <blockquote class="sponsor-modal-message">“${escapeHtml(message)}”</blockquote>
      <div class="sponsor-modal-actions">
        <a class="modal-primary-btn" href="${escapeHtml(profileUrl)}" target="_blank" rel="noopener noreferrer">
          <i class="fa-brands fa-github" aria-hidden="true"></i> ${escapeHtml(ui?.visitGithub || 'Visit GitHub Profile')}
        </a>
        <button type="button" class="modal-secondary-btn" id="btn-copy-sponsor-link">
          <i class="fa fa-link" aria-hidden="true"></i> <span>${escapeHtml(ui?.copyLink || 'Copy Link')}</span>
        </button>
      </div>
    </div>
  `;

  attachAvatarFallback(dialog);

  const copyBtn = dialog.querySelector('#btn-copy-sponsor-link');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}#sponsor=${encodeURIComponent(sponsor.username)}`;
      const labelEl = copyBtn.querySelector('span');
      try {
        await navigator.clipboard.writeText(shareUrl);
        if (labelEl) labelEl.textContent = ui?.linkCopied || 'Link Copied!';
      } catch {
        window.location.hash = `sponsor=${encodeURIComponent(sponsor.username)}`;
        if (labelEl) labelEl.textContent = ui?.linkCopied || 'Link Copied!';
      }
      setTimeout(() => {
        if (labelEl) labelEl.textContent = ui?.copyLink || 'Copy Link';
      }, 2000);
    });
  }

  if (dialog.open) dialog.close();
  dialog.showModal();
}

export function openSponsorFromHash(sponsorsList = currentSponsors, ui = currentUi) {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#sponsor=')) return;
  const targetUsername = decodeURIComponent(hash.slice('#sponsor='.length)).trim().toLowerCase();
  if (!targetUsername) return;
  const match = sponsorsList.find(s => String(s.username || '').toLowerCase() === targetUsername);
  if (match) {
    openSponsorModal(match, ui);
  }
}

export function renderHeader(site) {
  const heading = document.querySelector('header .heading-section h4');
  if (heading) heading.textContent = site.brandName;
}

export function renderLanguageSwitcher(activeLocale, languageLabels, onSelect) {
  const container = document.getElementById('lang-switcher');
  if (!container) return;

  container.setAttribute('aria-label', languageLabels?.label || 'Language');
  container.innerHTML = SUPPORTED_LOCALES.map(code => {
    const label = escapeHtml(languageLabels?.[code] || code.toUpperCase());
    const activeClass = code === activeLocale ? ' active' : '';
    return `<button type="button" class="lang-btn${activeClass}" data-locale="${code}" aria-pressed="${code === activeLocale}">${label}</button>`;
  }).join('');

  container.querySelectorAll('.lang-btn').forEach(btn => {
    btn.addEventListener('click', () => onSelect(btn.dataset.locale));
  });
}

export function renderBanner(banner) {
  const section = document.querySelector('.main-banner .header-text');
  if (!section) return;

  const subtitleEl = document.createElement('h6');
  subtitleEl.textContent = banner.subtitle || '';

  const titleEl = document.createElement('h4');
  renderSafeHtml(titleEl, banner.title);

  const btnWrap = document.createElement('div');
  btnWrap.className = 'main-button';
  const btnLink = document.createElement('a');
  btnLink.href = sanitizeUrl(banner.buttonUrl);
  btnLink.target = '_blank';
  btnLink.rel = 'noopener noreferrer';
  btnLink.textContent = banner.buttonText || '';
  btnWrap.appendChild(btnLink);

  section.replaceChildren(subtitleEl, titleEl, btnWrap);
}

function renderSponsorGrid(gridContainer, sponsorsList, ui) {
  const filtered = filterSponsors(sponsorsList);

  if (filtered.length === 0) {
    gridContainer.innerHTML = `
      <div class="sponsor-empty-state">
        <i class="fa fa-search" aria-hidden="true"></i>
        <p>${escapeHtml(ui?.noResults || 'No sponsors match your current filter.')}</p>
      </div>
    `;
    return;
  }

  let rowsHTML = '';
  for (let i = 0; i < filtered.length; i += 4) {
    const chunk = filtered.slice(i, i + 4);
    const cardsHTML = chunk
      .map(sponsor => {
        const tierBadge = sponsor.tier
          ? `<span class="tier-badge">${escapeHtml(sponsor.tier)}</span>`
          : '';
        const statusBadge =
          sponsor.active === false
            ? `<span class="status-badge is-alumni">${escapeHtml(ui?.alumniStatus || 'Alumni')}</span>`
            : '';
        const sinceMeta = sponsor.since
          ? `<small class="sponsor-since">${escapeHtml(ui?.sinceLabel || 'Since')} ${escapeHtml(sponsor.since)}</small>`
          : '';
        const quote = sponsor.message
          ? `<p class="sponsor-quote">“${escapeHtml(sponsor.message)}”</p>`
          : '';

        return `
      <div class="col-lg-3 col-sm-6">
        <div class="item sponsor-card-item">
          <button type="button" class="sponsor-card-trigger" data-username="${escapeHtml(sponsor.username)}" aria-label="${escapeHtml(sponsor.name)}">
            ${tierBadge || statusBadge ? `<div class="sponsor-badges">${tierBadge}${statusBadge}</div>` : ''}
            <img data-avatar="true" src="${escapeHtml(sanitizeUrl(sponsor.avatar, AVATAR_FALLBACK))}" alt="${escapeHtml(sponsor.name)}" width="200" height="200" loading="lazy">
            <h4>${escapeHtml(sponsor.name)}<br><span>github.com/${escapeHtml(sponsor.username)}</span></h4>
            ${sinceMeta}
            ${quote}
          </button>
        </div>
      </div>
    `;
      })
      .join('');
    rowsHTML += `<div class="row">${cardsHTML}</div>`;
  }

  gridContainer.innerHTML = rowsHTML;
  attachAvatarFallback(gridContainer);

  gridContainer.querySelectorAll('.sponsor-card-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      const username = btn.dataset.username;
      const sponsor = sponsorsList.find(s => s.username === username);
      if (sponsor) openSponsorModal(sponsor, ui);
    });
  });
}

export function renderSponsors(sponsors, ui = {}) {
  const container = document.getElementById('sponsors-container');
  if (!container) return;

  const list = sponsors.list || [];
  currentSponsors = list;
  currentUi = ui;

  const headingDiv = document.createElement('div');
  headingDiv.className = 'col-lg-12';
  const headingSection = document.createElement('div');
  headingSection.className = 'heading-section';
  const headingTitle = document.createElement('h4');
  renderSafeHtml(headingTitle, sponsors.sectionTitle);
  headingSection.appendChild(headingTitle);
  headingDiv.appendChild(headingSection);

  // Stats Bar
  const activeCount = list.filter(isSponsorActive).length;
  const distinctTiers = new Set(list.map(s => getSponsorTier(s, ui).toLowerCase())).size;
  const statsBar = document.createElement('div');
  statsBar.className = 'sponsor-stats-bar';
  statsBar.innerHTML = `
    <div class="stat-pill"><strong>${list.length}</strong><span>${escapeHtml(ui?.statsSponsors || 'Total Sponsors')}</span></div>
    <div class="stat-pill"><strong>${activeCount}</strong><span>${escapeHtml(ui?.statsActive || 'Active Sponsors')}</span></div>
    <div class="stat-pill"><strong>${distinctTiers}</strong><span>${escapeHtml(ui?.statsTiers || 'Sponsor Tiers')}</span></div>
  `;

  // Search & Filter Toolbar
  const filterOptions = buildFilterOptions(list, ui);
  if (!filterOptions.some(opt => opt.id === filterState.filter)) {
    filterState.filter = 'all';
  }

  const toolbar = document.createElement('div');
  toolbar.className = 'sponsor-toolbar';
  toolbar.innerHTML = `
    <div class="sponsor-search-wrap">
      <i class="fa fa-search" aria-hidden="true"></i>
      <input type="search" id="sponsor-search-input" class="sponsor-search-input" value="${escapeHtml(filterState.query)}" placeholder="${escapeHtml(ui?.searchPlaceholder || 'Search sponsor name or username...')}" aria-label="${escapeHtml(ui?.searchPlaceholder || 'Search sponsor')}">
    </div>
    <div class="sponsor-filter-pills" role="group" aria-label="Sponsor filters">
      ${filterOptions
        .map(
          opt =>
            `<button type="button" class="filter-pill${opt.id === filterState.filter ? ' active' : ''}" data-filter="${escapeHtml(opt.id)}" aria-pressed="${opt.id === filterState.filter}">${escapeHtml(opt.label)}</button>`
        )
        .join('')}
    </div>
  `;

  const gridContainer = document.createElement('div');
  gridContainer.id = 'sponsors-grid';

  const ctaWrap = document.createElement('div');
  ctaWrap.className = 'row';
  ctaWrap.innerHTML = `
    <div class="col-lg-12">
      <div class="main-button">
        <a href="${escapeHtml(sanitizeUrl(sponsors.ctaButtonUrl))}" target="_blank" rel="noopener noreferrer">${escapeHtml(sponsors.ctaButtonText)}</a>
      </div>
    </div>
  `;

  container.replaceChildren(headingDiv, statsBar, toolbar, gridContainer, ctaWrap);
  renderSponsorGrid(gridContainer, list, ui);

  const searchInput = toolbar.querySelector('#sponsor-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      filterState.query = e.target.value;
      renderSponsorGrid(gridContainer, list, ui);
    });
  }

  toolbar.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      filterState.filter = pill.dataset.filter || 'all';
      toolbar.querySelectorAll('.filter-pill').forEach(btn => {
        const isActive = btn === pill;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
      renderSponsorGrid(gridContainer, list, ui);
    });
  });
}

export function renderFooter(footer) {
  const footerEl = document.querySelector('footer .col-lg-12 p');
  if (footerEl) renderSafeHtml(footerEl, footer.copyright);
}

export function renderLoadError(ui, onRetry) {
  const container = document.getElementById('sponsors-container');
  if (!container) return;

  const title = ui?.loadErrorTitle || 'Failed to load sponsor data';
  const message = ui?.loadErrorMessage || 'Something went wrong while loading sponsors. Please try again.';
  const retryText = ui?.retryButton || 'Retry';

  container.innerHTML = `
    <div class="load-error-box" role="alert">
      <h4>${escapeHtml(title)}</h4>
      <p>${escapeHtml(message)}</p>
      <button type="button" class="retry-btn">${escapeHtml(retryText)}</button>
    </div>
  `;

  const retryBtn = container.querySelector('.retry-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', onRetry);
  }
}

export function renderAll(data, locale, onLocaleChange) {
  renderHeader(data.site);
  renderLanguageSwitcher(locale, data.language, onLocaleChange);
  renderBanner(data.banner);
  renderSponsors(data.sponsors, data.ui);
  renderFooter(data.footer);
  initModal();
}
