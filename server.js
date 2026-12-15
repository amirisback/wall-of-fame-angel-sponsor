/**
 * Wall of Fame — Dev Server
 * Serves static files + handles POST /api/save and POST /api/save-i18n
 * Usage: node server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { syncReadmeFromContent } = require('./sync-readme');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.resolve(__dirname);
const DATA_DIR = path.join(ROOT, 'data');
const CONTENT_PATH = path.join(DATA_DIR, 'content.json');
const MAX_BODY_BYTES = 1024 * 1024;
const ALLOWED_LOCALES = new Set(['id', 'en']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isString(value) {
  return typeof value === 'string';
}

function isAllowedHttpUrl(value) {
  if (!isString(value)) return false;
  const trimmed = value.trim();
  return trimmed === '' || /^https?:\/\//i.test(trimmed);
}

function validateContentSchema(data) {
  if (!isPlainObject(data)) return 'Root payload must be a JSON object.';
  if (!isPlainObject(data.site) || !isString(data.site.title) || !isString(data.site.brandName)) {
    return 'Invalid "site" object: title and brandName must be strings.';
  }
  if (
    !isPlainObject(data.banner) ||
    !isString(data.banner.subtitle) ||
    !isString(data.banner.title) ||
    !isString(data.banner.buttonText) ||
    !isAllowedHttpUrl(data.banner.buttonUrl)
  ) {
    return 'Invalid "banner" object.';
  }
  if (
    !isPlainObject(data.sponsors) ||
    !isString(data.sponsors.sectionTitle) ||
    !isString(data.sponsors.ctaButtonText) ||
    !isAllowedHttpUrl(data.sponsors.ctaButtonUrl) ||
    !Array.isArray(data.sponsors.list)
  ) {
    return 'Invalid "sponsors" object.';
  }

  for (let i = 0; i < data.sponsors.list.length; i += 1) {
    const item = data.sponsors.list[i];
    if (!isPlainObject(item)) return `sponsors.list[${i}] must be an object.`;
    if (!isString(item.name) || !isString(item.username)) {
      return `sponsors.list[${i}] requires string name and username.`;
    }
    if (!isAllowedHttpUrl(item.url) || !isAllowedHttpUrl(item.avatar)) {
      return `sponsors.list[${i}] url and avatar must be http(s) URLs.`;
    }
    if (item.tier !== undefined && !isString(item.tier)) {
      return `sponsors.list[${i}].tier must be a string.`;
    }
    if (item.since !== undefined && !isString(item.since)) {
      return `sponsors.list[${i}].since must be a string.`;
    }
    if (item.message !== undefined && !isString(item.message)) {
      return `sponsors.list[${i}].message must be a string.`;
    }
    if (item.active !== undefined && typeof item.active !== 'boolean') {
      return `sponsors.list[${i}].active must be a boolean.`;
    }
  }

  if (!isPlainObject(data.footer) || !isString(data.footer.copyright)) {
    return 'Invalid "footer" object: copyright must be a string.';
  }
  return null;
}

function validateI18nSchema(payload) {
  if (!isPlainObject(payload)) return 'Payload must be a JSON object.';
  if (!ALLOWED_LOCALES.has(payload.locale)) return 'Unsupported locale.';
  if (!isPlainObject(payload.data)) return 'Dictionary "data" must be an object.';

  const d = payload.data;
  const requiredSections = ['site', 'banner', 'sponsors', 'footer', 'seo', 'language'];
  for (const key of requiredSections) {
    if (!isPlainObject(d[key])) {
      return `Dictionary section "${key}" must be an object.`;
    }
  }
  return null;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytes = 0;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(Object.assign(new Error(`Invalid JSON: ${err.message}`), { statusCode: 400 }));
      }
    });
    req.on('error', err => reject(Object.assign(err, { statusCode: 400 })));
  });
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  const allowedOrigins = new Set([
    `http://127.0.0.1:${PORT}`,
    `http://localhost:${PORT}`,
  ]);
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function resolveSafeStaticPath(rawUrl) {
  const urlPath = (rawUrl || '/').split('?')[0];
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT, relative);

  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
    return null;
  }

  // Block sensitive dotfiles/directories (.env, .git, etc.)
  const segments = path.relative(ROOT, resolved).split(path.sep);
  if (segments.some(seg => seg === '.git' || seg.startsWith('.env') || seg === 'node_modules')) {
    return null;
  }

  return resolved;
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const reqPath = (req.url || '/').split('?')[0];

  // ── POST /api/save → validate & write content.json (+ sync README) ──
  if (req.method === 'POST' && reqPath === '/api/save') {
    try {
      const parsed = await readJsonBody(req);
      const validationError = validateContentSchema(parsed);
      if (validationError) {
        return sendJson(res, 400, { ok: false, message: validationError });
      }

      const pretty = JSON.stringify(parsed, null, 2) + '\n';
      fs.writeFileSync(CONTENT_PATH, pretty, 'utf-8');

      let readmeSynced = false;
      try {
        syncReadmeFromContent(parsed);
        readmeSynced = true;
      } catch (syncErr) {
        console.warn(`[${new Date().toLocaleTimeString()}] ! README sync skipped:`, syncErr.message);
      }

      console.log(`[${new Date().toLocaleTimeString()}] ✓ Saved data/content.json`);
      return sendJson(res, 200, {
        ok: true,
        message: readmeSynced
          ? 'content.json saved & README.md synced!'
          : 'content.json saved!',
      });
    } catch (err) {
      console.error(`[${new Date().toLocaleTimeString()}] ✕ Save error:`, err.message);
      return sendJson(res, err.statusCode || 400, { ok: false, message: err.message });
    }
  }

  // ── POST /api/save-i18n → validate & write data/<locale>.json ──
  if (req.method === 'POST' && reqPath === '/api/save-i18n') {
    try {
      const parsed = await readJsonBody(req);
      const validationError = validateI18nSchema(parsed);
      if (validationError) {
        return sendJson(res, 400, { ok: false, message: validationError });
      }

      const targetPath = path.join(DATA_DIR, `${parsed.locale}.json`);
      const pretty = JSON.stringify(parsed.data, null, 2) + '\n';
      fs.writeFileSync(targetPath, pretty, 'utf-8');

      console.log(`[${new Date().toLocaleTimeString()}] ✓ Saved data/${parsed.locale}.json`);
      return sendJson(res, 200, {
        ok: true,
        message: `data/${parsed.locale}.json saved!`,
      });
    } catch (err) {
      console.error(`[${new Date().toLocaleTimeString()}] ✕ i18n save error:`, err.message);
      return sendJson(res, err.statusCode || 400, { ok: false, message: err.message });
    }
  }

  // ── Static file serving (GET/HEAD only) ────────────────────────────
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Method not allowed');
  }

  const filePath = resolveSafeStaticPath(req.url);
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }

    const ext = path.extname(filePath).toLowerCase();
    fs.readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Internal server error');
      }

      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n  🚀 Dev server running at http://${HOST}:${PORT}`);
  console.log(`  📝 CMS editor at        http://${HOST}:${PORT}/cms.html`);
  console.log(`  💾 Save endpoint at      POST http://${HOST}:${PORT}/api/save\n`);
});
