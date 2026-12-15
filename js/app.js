/**
 * Wall of Fame - Modular Content Orchestrator
 * Loads content.json and i18n dictionaries, updates SEO metadata, and renders UI sections.
 */

import { DATA_PATHS } from './config.js';
import {
  getInitialLocale,
  loadDictionary,
  mergeLocalizedContent,
  normalizeLocale,
  persistLocale,
} from './i18n.js';
import { openSponsorFromHash, renderAll, renderLoadError } from './render.js';
import { updateSeo } from './seo.js';

let rawContent = null;
let currentLocale = getInitialLocale();

document.addEventListener('DOMContentLoaded', () => {
  setupStickyHeader();
  window.addEventListener('hashchange', () => openSponsorFromHash());
  init();
});

function hidePreloader() {
  const preloader = document.getElementById('js-preloader');
  if (preloader) preloader.classList.add('loaded');
}

function setupStickyHeader() {
  const header = document.querySelector('header');
  if (!header) return;

  const updateHeader = () => {
    const banner = document.querySelector('.header-text');
    const threshold = Math.max((banner?.offsetHeight || 200) - header.offsetHeight, 80);
    header.classList.toggle('background-header', window.scrollY >= threshold);
  };

  window.addEventListener('scroll', updateHeader, { passive: true });
  updateHeader();
}

async function init() {
  try {
    const response = await fetch(DATA_PATHS.content);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    rawContent = await response.json();
    await applyLocale(currentLocale);
    openSponsorFromHash();
  } catch (error) {
    console.error('Failed to initialize Wall of Fame:', error);
    let ui = {};
    try {
      const dict = await loadDictionary(currentLocale);
      ui = dict?.ui || {};
    } catch {
      // Fall back to default English error messages.
    }
    renderLoadError(ui, () => init());
  } finally {
    hidePreloader();
  }
}

async function applyLocale(nextLocale) {
  if (!rawContent) return;
  currentLocale = normalizeLocale(nextLocale);
  persistLocale(currentLocale);

  const dict = await loadDictionary(currentLocale);
  const localizedData = mergeLocalizedContent(rawContent, dict, currentLocale);

  updateSeo(localizedData, currentLocale);
  renderAll(localizedData, currentLocale, handleLocaleChange);
}

function handleLocaleChange(nextLocale) {
  if (normalizeLocale(nextLocale) === currentLocale) return;
  applyLocale(nextLocale).catch(error => {
    console.error('Failed to switch language:', error);
  });
}
