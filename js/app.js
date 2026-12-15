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
import { renderAll } from './render.js';
import { updateSeo } from './seo.js';

let rawContent = null;
let currentLocale = getInitialLocale();

document.addEventListener('DOMContentLoaded', init);

async function init() {
  try {
    const response = await fetch(DATA_PATHS.content);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    rawContent = await response.json();
    await applyLocale(currentLocale);
  } catch (error) {
    console.error('Failed to initialize Wall of Fame:', error);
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
