import {
  DATA_PATHS,
  DEFAULT_LOCALE,
  LOCALE_COOKIE_KEY,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
} from './config.js';

const dictionaryCache = new Map();

export function normalizeLocale(value) {
  if (!value || typeof value !== 'string') return DEFAULT_LOCALE;
  const normalized = value.trim().toLowerCase();
  return SUPPORTED_LOCALES.includes(normalized) ? normalized : DEFAULT_LOCALE;
}

export function getInitialLocale() {
  const params = new URLSearchParams(window.location.search);
  const queryLang = params.get('lang');
  if (queryLang && SUPPORTED_LOCALES.includes(queryLang.toLowerCase())) {
    return normalizeLocale(queryLang);
  }

  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored) return normalizeLocale(stored);
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }

  return normalizeLocale(document.documentElement.lang || DEFAULT_LOCALE);
}

export function persistLocale(locale) {
  const safeLocale = normalizeLocale(locale);
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, safeLocale);
  } catch {
    // Ignore storage access errors.
  }
  document.cookie = `${LOCALE_COOKIE_KEY}=${safeLocale}; path=/; max-age=31536000; SameSite=Lax`;
}

export async function loadDictionary(locale) {
  const safeLocale = normalizeLocale(locale);
  if (dictionaryCache.has(safeLocale)) {
    return dictionaryCache.get(safeLocale);
  }

  const response = await fetch(DATA_PATHS.dictionaries[safeLocale]);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} loading dictionary (${safeLocale})`);
  }

  const dict = await response.json();
  dictionaryCache.set(safeLocale, dict);
  return dict;
}

export function mergeLocalizedContent(content, dict, locale) {
  const useDictionaryText = locale !== DEFAULT_LOCALE;

  return {
    site: {
      title: useDictionaryText
        ? dict.site?.title || content.site.title
        : content.site.title || dict.site?.title,
      brandName: content.site.brandName,
    },
    banner: {
      subtitle: useDictionaryText
        ? dict.banner?.subtitle || content.banner.subtitle
        : content.banner.subtitle || dict.banner?.subtitle,
      title: useDictionaryText
        ? dict.banner?.title || content.banner.title
        : content.banner.title || dict.banner?.title,
      buttonText: useDictionaryText
        ? dict.banner?.buttonText || content.banner.buttonText
        : content.banner.buttonText || dict.banner?.buttonText,
      buttonUrl: content.banner.buttonUrl,
    },
    sponsors: {
      sectionTitle: useDictionaryText
        ? dict.sponsors?.sectionTitle || content.sponsors.sectionTitle
        : content.sponsors.sectionTitle || dict.sponsors?.sectionTitle,
      list: content.sponsors.list || [],
      ctaButtonText: useDictionaryText
        ? dict.sponsors?.ctaButtonText || content.sponsors.ctaButtonText
        : content.sponsors.ctaButtonText || dict.sponsors?.ctaButtonText,
      ctaButtonUrl: content.sponsors.ctaButtonUrl,
    },
    footer: {
      copyright: useDictionaryText
        ? dict.footer?.copyright || content.footer.copyright
        : content.footer.copyright || dict.footer?.copyright,
    },
    seo: dict.seo || {},
    language: dict.language || { label: 'Language', id: 'ID', en: 'EN' },
    ui: dict.ui || {},
  };
}
