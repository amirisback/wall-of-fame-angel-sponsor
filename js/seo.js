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

function upsertCanonicalLink(href) {
  if (!href) return;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function updateSeo(data, locale) {
  document.documentElement.lang = locale;
  document.title = data.site.title;

  const description = data.seo?.description || data.site.title;
  const pageUrl = `${window.location.origin}${window.location.pathname}`;
  const ogImage = data.seo?.image || new URL('assets/images/banner-bg.jpg', window.location.href).href;

  upsertCanonicalLink(pageUrl);
  upsertMetaTag('name', 'description', description);
  upsertMetaTag('property', 'og:title', data.site.title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:url', pageUrl);
  upsertMetaTag('property', 'og:image', ogImage);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', data.site.title);
  upsertMetaTag('name', 'twitter:description', description);
  upsertMetaTag('name', 'twitter:image', ogImage);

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
    url: pageUrl,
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
