function upsertMetaTag(attrName, attrValue, content) {
  if (!content) return;
  let meta = document.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute(attrName, attrValue);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

export function updateSeo(data, locale) {
  document.documentElement.lang = locale;
  document.title = data.site.title;

  const description = data.seo?.description || data.site.title;
  upsertMetaTag('name', 'description', description);
  upsertMetaTag('property', 'og:title', data.site.title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:type', 'website');

  const scriptId = 'structured-data';
  let script = document.getElementById(scriptId);
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: data.site.title,
    description,
    inLanguage: locale,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: (data.sponsors?.list || []).map((sponsor, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Person',
          name: sponsor.name,
          url: sponsor.url,
          image: sponsor.avatar,
        },
      })),
    },
  };

  script.textContent = JSON.stringify(structuredData);
}
