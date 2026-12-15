/**
 * Syncs sponsors from GitHub Sponsors GraphQL API into data/content.json and README.md.
 * Requires GITHUB_TOKEN in environment or .env (read:user / read:org scope).
 * Usage: node sync-github-sponsors.js
 */

const fs = require('fs');
const path = require('path');
const { syncReadmeFromContent } = require('./sync-readme');

const ROOT = __dirname;
const CONTENT_PATH = path.join(ROOT, 'data', 'content.json');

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

function normalizeTierName(tierName) {
  const raw = String(tierName || '').toLowerCase();
  if (raw.includes('angel')) return 'Angel';
  if (raw.includes('gold')) return 'Gold';
  if (raw.includes('silver')) return 'Silver';
  return tierName ? String(tierName).trim() : 'Sponsor';
}

async function fetchGitHubSponsors(token, login) {
  const query = `
    query($login: String!, $cursor: String) {
      user(login: $login) {
        sponsorshipsAsMaintainer(first: 100, after: $cursor, includePrivate: false, activeOnly: false) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            createdAt
            isActive
            tier {
              name
            }
            sponsorEntity {
              __typename
              ... on User {
                name
                login
                url
                avatarUrl
              }
              ... on Organization {
                name
                login
                url
                avatarUrl
              }
            }
          }
        }
      }
    }
  `;

  const allNodes = [];
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const resp = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'wall-of-fame-angel-sponsor-sync',
      },
      body: JSON.stringify({ query, variables: { login, cursor } }),
    });

    if (!resp.ok) {
      throw new Error(`GitHub GraphQL HTTP ${resp.status}`);
    }

    const payload = await resp.json();
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      throw new Error(payload.errors.map(e => e.message).join('; '));
    }

    const connection = payload.data?.user?.sponsorshipsAsMaintainer;
    if (!connection) {
      throw new Error(`No sponsorship data returned for user "${login}"`);
    }

    allNodes.push(...(connection.nodes || []));
    hasNextPage = Boolean(connection.pageInfo?.hasNextPage);
    cursor = connection.pageInfo?.endCursor || null;
  }

  return allNodes;
}

async function main() {
  loadEnvFile(path.join(ROOT, '.env'));

  const token = process.env.GITHUB_TOKEN;
  const login = process.env.GITHUB_SPONSORS_LOGIN || 'amirisback';

  if (!token) {
    console.error('✕ GITHUB_TOKEN is not set. Add GITHUB_TOKEN to .env or environment variables.');
    process.exitCode = 1;
    return;
  }

  const content = JSON.parse(fs.readFileSync(CONTENT_PATH, 'utf-8'));
  const existingList = Array.isArray(content?.sponsors?.list) ? content.sponsors.list : [];
  const existingByUsername = new Map(
    existingList
      .filter(item => item && item.username)
      .map(item => [String(item.username).toLowerCase(), item])
  );

  const nodes = await fetchGitHubSponsors(token, login);
  let added = 0;
  let updated = 0;

  for (const node of nodes) {
    const entity = node?.sponsorEntity;
    if (!entity || !entity.login) continue;

    const key = String(entity.login).toLowerCase();
    const prev = existingByUsername.get(key);
    const since = node.createdAt ? String(node.createdAt).slice(0, 10) : '';

    if (prev) {
      prev.name = entity.name || prev.name || entity.login;
      prev.url = entity.url || prev.url;
      prev.avatar = entity.avatarUrl || prev.avatar;
      if (!prev.tier && node.tier?.name) prev.tier = normalizeTierName(node.tier.name);
      if (!prev.since && since) prev.since = since;
      if (typeof prev.active !== 'boolean') prev.active = Boolean(node.isActive);
      updated += 1;
    } else {
      const entry = {
        name: entity.name || entity.login,
        username: entity.login,
        url: entity.url || `https://github.com/${entity.login}`,
        avatar: entity.avatarUrl || '',
        tier: normalizeTierName(node.tier?.name),
        active: Boolean(node.isActive),
        since,
      };
      existingList.push(entry);
      existingByUsername.set(key, entry);
      added += 1;
    }
  }

  content.sponsors.list = existingList;
  fs.writeFileSync(CONTENT_PATH, JSON.stringify(content, null, 2) + '\n', 'utf-8');
  syncReadmeFromContent(content);

  console.log(`✓ GitHub Sponsors sync complete: ${added} added, ${updated} updated (${existingList.length} total).`);
}

main().catch(err => {
  console.error('✕ Sync failed:', err.message);
  process.exitCode = 1;
});
