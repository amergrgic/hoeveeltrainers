// Static site builder for hoeveeltrainers.nl
// Usage: node scripts/build.mjs   (writes dist/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const SRC_DIR = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://hoeveeltrainers.nl';
const ORDER = ['feyenoord', 'ajax', 'psv', 'oranje'];

const read = (p) => fs.readFileSync(p, 'utf8');

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SITE_CFG = JSON.parse(read(path.join(DATA_DIR, 'site.json')));

function analyticsTag() {
  const u = SITE_CFG.umami || {};
  if (!u.websiteId) return '';
  return `<script defer src="${u.src}" data-website-id="${u.websiteId}" data-domains="${u.domains}" ` +
    `data-exclude-search="true" data-do-not-track="true"></script>`;
}

function loadClubs() {
  const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json') && f !== 'site.json').map((f) => f.replace(/\.json$/, ''));
  files.sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
  return files.map((slug) => {
    const club = JSON.parse(read(path.join(DATA_DIR, slug + '.json')));
    if (club.slug !== slug) throw new Error(`data/${slug}.json has slug "${club.slug}"`);
    return club;
  });
}

function counts(club) {
  const ids = new Set(club.stints.map((r) => r[1]));
  return { people: ids.size, spells: club.stints.length, interim: club.stints.filter((r) => r[4]).length };
}

function renderClub(template, club, all) {
  const c = counts(club);
  const roleTag = `${club.name}-${club.rolePlural}`;
  const others = all.filter((o) => o.slug !== club.slug)
    .map((o) => `<a href="../${o.slug}/">${escapeHtml(o.name)}</a>`).join(' · ');
  const map = {
    TITLE: club.title,
    DESCRIPTION: club.description,
    CANONICAL: `${SITE}/${club.slug}/`,
    OG_IMAGE: `${SITE}/og/${club.slug}.png`,
    ACCENT: club.theme.accent,
    ACCENT_DARK: club.theme.accentDark,
    ACCENT_BRIGHT: club.theme.accentBright,
    FLAG_CLASS: `flag--${club.theme.flag}`,
    MASTHEAD: club.masthead,
    ROLE_RANGE: `${club.unit1} · ${club.range}`,
    H1: club.h1,
    LEDE: club.lede,
    EYEBROW_ALL: `Alle ${club.rolePlural} · ${club.sinceText}`,
    UNIT1: club.unit1,
    UNIT2: club.unit2,
    BAND_ALL: `Elke periode ${club.sinceText}`,
    LIST_ALL: `Alle ${club.rolePlural}`,
    ROLE: club.role,
    ROLE_PLURAL: club.rolePlural,
    ROLE_TAG: roleTag,
    SOURCE: club.source,
    MORE: `${others} · <a href="../">alle clubs</a>`,
  };
  const RAW = new Set(['MORE']); // pre-built HTML (links)
  let html = template;
  for (const [k, v] of Object.entries(map)) {
    html = html.split(`{{${k}}}`).join(RAW.has(k) ? v : escapeHtml(v));
  }
  // club config + data for the page script (escape < so the JSON can never close the script tag)
  const json = JSON.stringify(club).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  html = html.split('{{CLUB_JSON}}').join(json);
  html = html.split('{{ANALYTICS}}').join(analyticsTag());
  const left = html.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`${club.slug}: unresolved tokens ${left.join(', ')}`);
  return { html, counts: c };
}

function renderHub(template, all) {
  const cards = all.map((club) => {
    const c = counts(club);
    const meta = `${c.spells} periodes · ${c.people} ${escapeHtml(club.rolePlural)} · ${club.sinceText}`;
    return `    <li class="club" style="--c:${club.theme.accent}">
      <a href="${club.slug}/">
        <span class="flag flag--${club.theme.flag}" aria-hidden="true"></span>
        <span class="club-text">
          <span class="club-name">${escapeHtml(club.name)}</span>
          <span class="club-meta">${meta}</span>
        </span>
        <span class="club-go" aria-hidden="true">→</span>
      </a>
    </li>`;
  }).join('\n');
  return template.split('{{CARDS}}').join(cards).split('{{ANALYTICS}}').join(analyticsTag());
}

const clubs = loadClubs();
const pageTemplate = read(path.join(SRC_DIR, 'page.template.html'));
const hubTemplate = read(path.join(SRC_DIR, 'hub.template.html'));

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const club of clubs) {
  const { html, counts: c } = renderClub(pageTemplate, club, clubs);
  const dir = path.join(DIST, club.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`built ${club.slug}/index.html — ${c.people} ${club.rolePlural} / ${c.spells} periodes (${c.interim} interim)`);
}

fs.writeFileSync(path.join(DIST, 'index.html'), renderHub(hubTemplate, clubs));

// privacy statement (static, no analytics script)
fs.mkdirSync(path.join(DIST, 'privacy'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'privacy', 'index.html'), read(path.join(SRC_DIR, 'privacy.template.html')));

// 404 → home
fs.writeFileSync(path.join(DIST, '404.html'),
  '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="robots" content="noindex">' +
  '<meta http-equiv="refresh" content="0; url=/"><title>Niet gevonden | hoeveeltrainers.nl</title></head>' +
  '<body><p>Deze pagina bestaat niet. <a href="/">Ga naar hoeveeltrainers.nl</a>.</p></body></html>\n');

// sitemap + robots
const today = new Date().toISOString().slice(0, 10);
const urls = [`${SITE}/`, ...clubs.map((c) => `${SITE}/${c.slug}/`), `${SITE}/privacy/`];
fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
  '\n</urlset>\n');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);

// favicon
const fav = path.join(SRC_DIR, 'assets', 'favicon.svg');
if (fs.existsSync(fav)) fs.copyFileSync(fav, path.join(DIST, 'favicon.svg'));

// static assets (og images)
const ogDir = path.join(SRC_DIR, 'assets', 'og');
if (fs.existsSync(ogDir)) {
  fs.mkdirSync(path.join(DIST, 'og'), { recursive: true });
  for (const f of fs.readdirSync(ogDir)) {
    fs.copyFileSync(path.join(ogDir, f), path.join(DIST, 'og', f));
  }
  console.log(`copied ${fs.readdirSync(ogDir).length} og assets`);
}

console.log(`built hub + ${clubs.length} club pages into dist/`);
