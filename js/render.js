import { SUPPORTED_LOCALES } from './config.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

  section.innerHTML = `
    <h6>${escapeHtml(banner.subtitle)}</h6>
    <h4>${banner.title}</h4>
    <div class="main-button">
      <a href="${escapeHtml(banner.buttonUrl)}">${escapeHtml(banner.buttonText)}</a>
    </div>
  `;
}

export function renderSponsors(sponsors) {
  const container = document.getElementById('sponsors-container');
  if (!container) return;

  const headingDiv = document.createElement('div');
  headingDiv.className = 'col-lg-12';
  headingDiv.innerHTML = `
    <div class="heading-section">
      <h4>${sponsors.sectionTitle}</h4>
    </div>
  `;

  const list = sponsors.list || [];
  let rowsHTML = '';
  for (let i = 0; i < list.length; i += 4) {
    const chunk = list.slice(i, i + 4);
    const cardsHTML = chunk
      .map(
        sponsor => `
      <div class="col-lg-3 col-sm-6">
        <div class="item">
          <a href="${escapeHtml(sponsor.url)}">
            <img src="${escapeHtml(sponsor.avatar)}" alt="${escapeHtml(sponsor.name)}">
            <h4>${escapeHtml(sponsor.name)}<br><span>github.com/${escapeHtml(sponsor.username)}</span></h4>
          </a>
        </div>
      </div>
    `
      )
      .join('');
    rowsHTML += `<div class="row">${cardsHTML}</div>`;
  }

  const ctaHTML = `
    <div class="row">
      <div class="col-lg-12">
        <div class="main-button">
          <a href="${escapeHtml(sponsors.ctaButtonUrl)}">${escapeHtml(sponsors.ctaButtonText)}</a>
        </div>
      </div>
    </div>
  `;

  container.innerHTML = '';
  container.appendChild(headingDiv);
  container.insertAdjacentHTML('beforeend', rowsHTML + ctaHTML);
}

export function renderFooter(footer) {
  const footerEl = document.querySelector('footer .col-lg-12 p');
  if (footerEl) footerEl.innerHTML = footer.copyright;
}

export function renderAll(data, locale, onLocaleChange) {
  renderHeader(data.site);
  renderLanguageSwitcher(locale, data.language, onLocaleChange);
  renderBanner(data.banner);
  renderSponsors(data.sponsors);
  renderFooter(data.footer);
}
