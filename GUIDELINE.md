# Architecture & Coding Guidelines

## Overview
Static modular web application with a local Node.js development server and JSON-backed CMS.
All code stays strictly within existing directories (`assets/`, `data/`, `js/`, `vendor/`, `.github/`).

## Directory Mapping
- `data/`: Single source of truth for site content (`content.json`) and i18n dictionaries (`id.json`, `en.json`).
- `js/`: Browser ES modules (`config.js`, `i18n.js`, `seo.js`, `render.js`, `app.js`) and template UI scripts (`custom.js`, `isotope.js`, `isotope.min.js`, `owl-carousel.js`, `popup.js`, `tabs.js`).
- `assets/`: Static stylesheets, images, and webfonts.
- `vendor/`: Third-party CSS/JS libraries (Bootstrap, jQuery).
- `.github/`: GitHub funding configuration.
- Root: Entry HTML (`index.html`), local CMS (`cms.html`), dev server (`server.js`), and project config (`package.json`, `.env`).

## Coding Standards
- **Zero-build ES Modules:** Keep `js/*.js` pure browser ES modules with explicit `.js` import extensions.
- **No external runtime npm dependencies:** `server.js` uses built-in Node.js modules only (`http`, `fs`, `path`).
- **CMS Compatibility:** Preserve the schema of `data/content.json` (`site`, `banner`, `sponsors`, `footer`) so `cms.html` continues to load and save cleanly.
- **Sponsor Sync:** Whenever adding/removing sponsors in `data/content.json`, update the Wall of Fame table in `README.md`.
- **i18n Rules:** Keep `data/id.json` and `data/en.json` keys aligned; `content.json` remains the canonical source for sponsor items, URLs, and brand name.
