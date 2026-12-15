# AI Agent Instructions

## Repository Rules
1. **Do not create new directories.** Reuse existing folders (`assets/`, `data/`, `js/`, `vendor/`, `.github/`).
2. **Preserve `cms.html` compatibility.** Keep `data/content.json` structure (`site`, `banner`, `sponsors.list`, `footer`) intact and compatible with `POST /api/save` in `server.js`.
3. **Sync documentation on sponsor changes.** Update both `data/content.json` and the HTML table in `README.md` when adding or modifying sponsors.
4. **Keep modules focused.**
   - `js/config.js`: Constants, locale list, data file paths.
   - `js/i18n.js`: Locale resolution, persistence, dictionary loading, content merging.
   - `js/seo.js`: Document metadata (`<title>`, `<meta>`, Open Graph) and JSON-LD structured data.
   - `js/render.js`: DOM rendering for header, language switcher, banner, sponsor grid, and footer.
   - `js/app.js`: Bootstrapper and state orchestration.
5. **Verification:** Run `npm run lint` and `npm run validate` after modifying any `.js` or `.json` file.
