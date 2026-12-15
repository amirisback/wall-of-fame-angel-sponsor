/**
 * Syncs the HTML sponsor table in README.md from data/content.json.
 * Usage: node sync-readme.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CONTENT_PATH = path.join(ROOT, 'data', 'content.json');
const README_PATH = path.join(ROOT, 'README.md');
const COLUMNS_PER_ROW = 7;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHttpUrl(url) {
  const raw = String(url ?? '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return '#';
}

function buildSponsorTable(sponsors) {
  if (!Array.isArray(sponsors) || sponsors.length === 0) {
    return '<table>\n  <tr>\n    <td align="center">No sponsors yet.</td>\n  </tr>\n</table>';
  }

  const rows = [];
  for (let i = 0; i < sponsors.length; i += COLUMNS_PER_ROW) {
    const chunk = sponsors.slice(i, i + COLUMNS_PER_ROW);
    const avatarCells = chunk
      .map(sponsor => {
        const href = escapeHtml(sanitizeHttpUrl(sponsor.url));
        const avatar = escapeHtml(sanitizeHttpUrl(sponsor.avatar));
        const name = escapeHtml(sponsor.name || sponsor.username || 'Sponsor');
        return [
          '      <td align="center">',
          `        <a align="center" href="${href}">`,
          `          <img align="center" src="${avatar}" width="100px;" alt="${name}"/>`,
          '        </a>',
          '      </td>',
        ].join('\n');
      })
      .join('\n');

    const nameCells = chunk
      .map(sponsor => {
        const href = escapeHtml(sanitizeHttpUrl(sponsor.url));
        const name = escapeHtml(sponsor.name || sponsor.username || 'Sponsor');
        return [
          '      <td align="center">',
          `        <a align="center" href="${href}">`,
          `          <span align="center">${name}</span>`,
          '        </a>',
          '      </td>',
        ].join('\n');
      })
      .join('\n');

    rows.push(`    <tr>\n${avatarCells}\n    </tr>\n    <tr>\n${nameCells}\n    </tr>`);
  }

  return `<table>\n${rows.join('\n')}\n</table>`;
}

function syncReadmeFromContent(content, readmePath = README_PATH) {
  const readme = fs.readFileSync(readmePath, 'utf-8');
  const tableHtml = buildSponsorTable(content?.sponsors?.list || []);
  const tableRegex = /<table>[\s\S]*?<\/table>/i;

  if (!tableRegex.test(readme)) {
    throw new Error('Could not find <table>...</table> block in README.md');
  }

  const updated = readme.replace(tableRegex, tableHtml);
  fs.writeFileSync(readmePath, updated, 'utf-8');
  return (content?.sponsors?.list || []).length;
}

if (require.main === module) {
  const content = JSON.parse(fs.readFileSync(CONTENT_PATH, 'utf-8'));
  const count = syncReadmeFromContent(content);
  console.log(`✓ Synced ${count} sponsor(s) into README.md`);
}

module.exports = {
  buildSponsorTable,
  syncReadmeFromContent,
};
