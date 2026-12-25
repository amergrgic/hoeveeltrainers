// Static site builder for hoeveeltrainers.nl
// Usage: node scripts/build.mjs   (writes dist/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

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

// Conservative CSS minifier for the generated output: strips comments and collapses whitespace
// (never touches quoted strings or calc() spacing).
function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};:,>])\s*/g, '$1')
    .replace(/;}/g, '}');
}
function minifyStyleBlocks(html) {
  return html.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => '<style>' + minifyCss(css).trim() + '</style>');
}

// Inline the @font-face rules into each page (rewriting the font URLs for the page's depth) so the
// fonts start downloading with the HTML instead of waiting for a separate render-blocking CSS file.
const FONT_CSS_SRC = read(path.join(SRC_DIR, 'assets', 'fonts', 'fonts.css'));
function fontFaceStyle(prefix) {
  const css = FONT_CSS_SRC
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/url\('([^']+)'\)/g, (_, f) => `url('${prefix}${f}')`);
  return `<style>${minifyCss(css)}</style>`;
}
function inlineFonts(html, prefix) {
  const link = `<link rel="stylesheet" href="${prefix}fonts.css">`;
  if (!html.includes(link)) throw new Error('fonts.css link not found for prefix ' + prefix);
  return html.split(link).join(fontFaceStyle(prefix));
}

// ---- formatting helpers mirroring the client script (src/page.template.html) ----
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MONTHS_LONG = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const WORDS = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];
const NB = '\u00A0';
const DASH = NB + '–' + NB;
const now = new Date();
const TODAY_M = now.getFullYear() * 12 + now.getMonth();
const parseM = (s) => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; };
const fmtM = (x) => MONTHS[x % 12] + NB + Math.floor(x / 12);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const durText = (n) => {
  if (n >= 12) { const y = Math.floor(n / 12), m = n % 12; return y + 'j' + (m ? ' ' + m + 'm' : ''); }
  return n + 'm';
};
const endLabelM = (endM) => (endM > TODAY_M ? 'nu' : fmtM(endM));
const spellMonthsM = (startM, endM) => Math.min(endM, TODAY_M) - startM + 1;
const joinNames = (names) => (names.length <= 1 ? names.join('') : names.slice(0, -1).join(', ') + ' en ' + names[names.length - 1]);
const plain = (s) => String(s).replace(/\u00A0/g, ' ');

const SITE_CFG = JSON.parse(read(path.join(DATA_DIR, 'site.json')));

// Content-Security-Policy (meta tag; GitHub Pages cannot send headers). The only external script
// is the self-hosted Umami tracker; inline scripts must match the per-page sha256 hash.
// frame-ancestors is deliberately omitted: it is ignored in <meta> (needs a real HTTP header,
// which GitHub Pages cannot set) and only logs a console error.
const CSP_BASE = "default-src 'self'; script-src 'self' https://analytics.amergrgic.com; " +
  "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; " +
  "connect-src 'self' https://analytics.amergrgic.com; manifest-src 'self'; object-src 'none'; " +
  "base-uri 'none'; form-action 'none'";
const CSP_NO_SCRIPT = CSP_BASE.replace("script-src 'self' https://analytics.amergrgic.com", "script-src 'none'");
function cspWithHash(scriptText) {
  const hash = crypto.createHash('sha256').update(scriptText).digest('base64');
  return CSP_BASE.replace("script-src 'self'", `script-src 'self' 'sha256-${hash}'`);
}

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

// Build-time model of a club, matching computeWindow() in the page script for the "all" view.
function clubModel(club) {
  const rows = club.stints.map((r) => ({
    name: r[0], pid: r[1], startM: parseM(r[2]), endM: r[3] ? parseM(r[3]) : Infinity, interim: !!r[4],
  }));
  rows.sort((a, b) => a.startM - b.startM || (a.endM === b.endM ? 0 : a.endM - b.endM));
  const persons = [], byPid = {};
  rows.forEach((s) => {
    if (!byPid[s.pid]) { byPid[s.pid] = { name: s.name, pid: s.pid, spells: [] }; persons.push(byPid[s.pid]); }
    s.person = byPid[s.pid];
    s.spellIndex = byPid[s.pid].spells.length;
    byPid[s.pid].spells.push(s);
  });
  const current = rows.filter((s) => s.startM <= TODAY_M && s.endM >= TODAY_M).sort((a, b) => a.startM - b.startM).pop();
  return {
    club, rows, persons, current,
    interim: rows.filter((s) => s.interim).length,
    returning: persons.filter((p) => p.spells.length > 1).length,
  };
}

function explainAll(model) {
  const { rows, persons, interim, returning, club } = model;
  let out = rows.length + ' periodes als ' + club.role + ', verdeeld over ' + persons.length +
    (persons.length === 1 ? ' man' : ' mannen') + ' ' + club.sinceText + '. ';
  if (interim) out += interim === 1 ? 'Daarvan was er 1 interim of waarnemend. ' : 'Daarvan waren er ' + interim + ' interim of waarnemend. ';
  out += returning === 0
    ? 'Geen van hen kwam terug voor een tweede periode.'
    : cap(returning <= 10 ? WORDS[returning] : String(returning)) + ' van hen kwam' + (returning === 1 ? '' : 'en') + ' terug voor een extra periode.';
  return out;
}

// Prerendered all-time coach list, identical to what render() draws for the "all" view (crawlable / no-JS).
function coachesHtml(model) {
  return model.persons.map((p, i) => {
    const tags = [];
    if (model.current && p.pid === model.current.pid) tags.push('<span class="tag tag--now">nu</span>');
    if (p.spells.length > 1) tags.push(`<span class="tag tag--multi">${p.spells.length} periodes</span>`);
    const meta = p.spells.map((s) => {
      const range = s.startM === s.endM ? fmtM(s.startM) : fmtM(s.startM) + DASH + endLabelM(s.endM);
      return `<span class="spell">${range} · ${durText(spellMonthsM(s.startM, s.endM))}${s.interim ? ' · interim' : ''}</span>`;
    }).join('');
    return `<li class="coach"><span class="idx">${('0' + (i + 1)).slice(-2)}</span><div class="name">${escapeHtml(p.name)}</div>` +
      `<div class="tags">${tags.join('')}</div><div class="meta">${meta}</div></li>`;
  }).join('\n');
}

function faqItems(model) {
  const { rows, persons, current, interim, club } = model;
  const first = rows[0];
  const maxSpells = Math.max(...persons.map((p) => p.spells.length));
  const top = persons.filter((p) => p.spells.length === maxSpells).map((p) => p.name);
  const topAnswer = top.length === 1
    ? `${top[0]} had ${maxSpells} periodes als ${club.role}.`
    : `${joinNames(top)} hadden elk ${maxSpells} periodes als ${club.role}.`;
  const longest = rows.slice().sort((a, b) => spellMonthsM(b.startM, b.endM) - spellMonthsM(a.startM, a.endM))[0];
  const items = [
    {
      q: `Hoeveel ${club.rolePlural} heeft ${club.name} gehad?`,
      a: `Sinds ${fmtM(first.startM)} heeft ${club.name} ${persons.length} verschillende ${club.rolePlural} gehad, samen ${rows.length} periodes. Daarvan waren er ${interim} interim of waarnemend.`,
    },
    {
      q: `Wie is de huidige ${club.role} van ${club.name}?`,
      a: current
        ? `${current.name} is sinds ${fmtM(current.startM)} ${club.role}${current.interim ? ' (interim)' : ''}.`
        : `Er is geen ${club.role} geregistreerd.`,
    },
    {
      q: `Wie was de eerste ${club.role} van ${club.name}?`,
      a: `${first.name} was de eerste ${club.role}, van ${fmtM(first.startM)}${DASH}${endLabelM(first.endM)}.`,
    },
    {
      q: `Welke ${club.role} had de meeste periodes bij ${club.name}?`,
      a: topAnswer,
    },
    {
      q: `Wie stond het langst achtereenvolgens als ${club.role} bij ${club.name}?`,
      a: `${longest.name} (${fmtM(longest.startM)}${DASH}${endLabelM(longest.endM)}, ${durText(spellMonthsM(longest.startM, longest.endM))}).`,
    },
  ];
  return items;
}

function faqHtml(items) {
  return items.map((it) => `    <h3>${escapeHtml(it.q)}</h3>\n    <p>${escapeHtml(it.a)}</p>`).join('\n');
}

function jsonLd(club, items) {
  const canonical = `${SITE}/${club.slug}/`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': canonical + '#webpage', url: canonical, name: club.title,
        description: club.description, inLanguage: 'nl-NL',
        isPartOf: { '@type': 'WebSite', name: 'hoeveeltrainers.nl', url: SITE + '/' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Alle clubs', item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name: club.name, item: canonical },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: items.map((it) => ({
          '@type': 'Question', name: plain(it.q),
          acceptedAnswer: { '@type': 'Answer', text: plain(it.a) },
        })),
      },
    ],
  };
  return '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
}

// The app script (identical for every club) is served as a shared, hashed external file with
// defer: the club pages shrink to their markup/CSS and browsers can paint the prerendered content
// while the script downloads; repeat visits between club pages reuse the cached file.
function minifyJs(src) {
  if (src.includes('`')) throw new Error('minifyJs: template literal found; refusing to strip');
  return src.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).join('\n');
}

function renderClub(template, club, all) {
  const c = counts(club);
  const model = clubModel(club);
  const items = faqItems(model);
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
    LIST_ALL: `Alle ${c.people} ${club.rolePlural}`,
    ROLE: club.role,
    ROLE_PLURAL: club.rolePlural,
    ROLE_TAG: roleTag,
    SLUG: club.slug,
    SOURCE: club.source,
    MORE: `${others} · <a href="../">alle clubs</a>`,
    NUM_PEOPLE: String(c.people),
    NUM_SPELLS: String(c.spells),
    EXPLAIN_ALL: explainAll(model),
    FOOT_COUNT: `${c.spells} periodes door ${c.people} ${club.rolePlural} ${club.sinceText}.`,
    COACHES_HTML: coachesHtml(model),
    FAQ_HTML: faqHtml(items),
    JSONLD: jsonLd(club, items),
  };
  const RAW = new Set(['MORE', 'COACHES_HTML', 'FAQ_HTML', 'JSONLD']); // pre-built HTML
  let html = template;
  for (const [k, v] of Object.entries(map)) {
    html = html.split(`{{${k}}}`).join(RAW.has(k) ? v : escapeHtml(v));
  }
  // club config + data for the page script (escape < so the JSON can never close the script tag)
  const json = JSON.stringify(club).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  html = html.split('{{CLUB_JSON}}').join(json);
  html = html.replace(appMatch[0], `<script src="../${appFile}" defer></script>`);
  html = html.split('{{CSP}}').join(cspWithHash(`window.CLUB = ${json};`));
  html = html.split('{{ANALYTICS}}').join(analyticsTag());
  const left = html.match(/\{\{[A-Z_]+\}\}/g);
  if (left) throw new Error(`${club.slug}: unresolved tokens ${left.join(', ')}`);
  return { html: inlineFonts(minifyStyleBlocks(html), '../fonts/'), counts: c };
}

const monthYear = (ym) => { const [y, m] = ym.split('-').map(Number); return MONTHS_LONG[m - 1] + '\u00A0' + y; };

// Hub structured data: WebSite + WebPage + the four club pages as an ItemList.
function jsonLdHub(all) {
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite', '@id': SITE + '/#website', url: SITE + '/', name: 'hoeveeltrainers.nl',
        description: 'Hoeveel trainers heb jij meegemaakt? Tel de hoofdtrainers van Feyenoord, Ajax, PSV en Oranje sinds je geboortedag.',
        inLanguage: 'nl-NL',
      },
      {
        '@type': 'WebPage', '@id': SITE + '/#webpage', url: SITE + '/', name: 'Hoeveel trainers heb jij meegemaakt?',
        description: 'Kies je club, vul je geboortedatum in en zie hoeveel trainers en periodes er in jouw leven vallen. Feyenoord, Ajax, PSV en Oranje.',
        inLanguage: 'nl-NL', isPartOf: { '@id': SITE + '/#website' },
      },
      {
        '@type': 'ItemList',
        itemListElement: all.map((club, i) => {
          const c = counts(club);
          return {
            '@type': 'ListItem', position: i + 1, name: club.name, url: `${SITE}/${club.slug}/`,
            description: `${c.people} ${club.rolePlural} in ${c.spells} periodes ${club.sinceText}`,
          };
        }),
      },
    ],
  };
  return '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
}

function jsonLdPrivacy() {
  const ld = {
    '@context': 'https://schema.org', '@type': 'WebPage', '@id': SITE + '/privacy/#webpage',
    url: SITE + '/privacy/', name: 'Privacyverklaring | hoeveeltrainers.nl',
    description: 'We slaan niets van je op: je geboortedatum blijft in je browser en bezoekstatistieken zijn anoniem en cookieloos.',
    inLanguage: 'nl-NL', isPartOf: { '@type': 'WebSite', name: 'hoeveeltrainers.nl', url: SITE + '/' },
  };
  return '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>';
}

// llms.txt (https://llmstxt.org) + llms-full.txt: Markdown summaries generated from the same data.
function llmsTxt(all) {
  const lines = [
    '# hoeveeltrainers.nl',
    '',
    '> Hoeveel trainers heb jij meegemaakt? Kies een Nederlandse club of Oranje, vul je geboortedatum in en zie hoeveel hoofdtrainers en trainersperiodes er sinds je geboortedag in jouw leven vallen.',
    '',
    'Onafhankelijke Nederlandse fansite (niet verbonden aan een club of de KNVB), zonder account en zonder opslag van persoonsgegevens. Telregel: een periode telt mee als hij overlapt met een maand vanaf je geboortemaand tot vandaag; interim- en waarnemend trainers tellen mee; spelerscommissies, assistenten en keeperstrainers niet.',
    '',
    '## Clubpagina\'s',
  ];
  for (const club of all) {
    const c = counts(club);
    lines.push(`- [${club.name} — ${club.rolePlural} sinds je geboortedag](${SITE}/${club.slug}/): ${c.people} ${club.rolePlural} in ${c.spells} periodes ${club.sinceText}; met tijdlijn, lijst, vergelijking van twee geboortedata en deelbare verhaal-afbeelding.`);
  }
  lines.push('', '## Overig');
  lines.push(`- [Privacyverklaring](${SITE}/privacy/): geen account, geen cookies, geen opslag; anonieme cookieloze statistieken.`);
  lines.push(`- [Volledige inhoud als Markdown](${SITE}/llms-full.txt): alle trainersperiodes en veelgestelde vragen per club.`);
  lines.push('', `Gemaakt door amergrgic.com — https://amergrgic.com`);
  return lines.join('\n') + '\n';
}

function llmsFull(all) {
  const lines = [
    '# hoeveeltrainers.nl — volledige inhoud',
    '',
    '> Hoeveel trainers heb jij meegemaakt?',
    '',
    'Kies een club (Feyenoord, Ajax, PSV of Oranje), vul een geboortedatum in en de site telt hoeveel verschillende hoofdtrainers en hoeveel trainersperiodes er overlappen met jouw leven (geboortemaand t/m de peildatum). De site is Nederlands en rekent volledig in de browser; er wordt niets opgeslagen.',
    '',
    'Telregel: een periode telt als hij overlapt met een maand vanaf de geboortemaand. Interim-trainers en waarnemers tellen mee; spelerscommissies, assistenten en keeperstrainers niet. Huidige periodes lopen tot de peildatum (' + now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + ').',
    '',
  ];
  for (const club of all) {
    const c = counts(club);
    const model = clubModel(club);
    const items = faqItems(model);
    lines.push(`## ${club.name}`, '');
    lines.push(`${club.masthead}. ${c.people} verschillende ${club.rolePlural} in ${c.spells} periodes ${club.sinceText} (waarvan ${c.interim} interim of waarnemend).`);
    lines.push('', `### Veelgestelde vragen`, '');
    for (const it of items) lines.push(`**${plain(it.q)}**`, '', plain(it.a), '');
    lines.push(`### Alle periodes`, '', '| Trainer | Van | Tot | Interim |', '| --- | --- | --- | --- |');
    for (const r of club.stints) {
      lines.push(`| ${r[0].replace(/\|/g, '/')} | ${monthYear(r[2]).replace(/\u00A0/g, ' ')} | ${r[3] === null ? 'heden' : monthYear(r[3]).replace(/\u00A0/g, ' ')} | ${r[4] ? 'ja' : 'nee'} |`);
    }
    lines.push('', `Bron: ${club.source}`, '', `Clubpagina: ${SITE}/${club.slug}/`, '');
  }
  lines.push('## Over', '', 'Onafhankelijke fansite, niet verbonden aan een club of de KNVB. We slaan geen persoonsgegevens op; zie ' + SITE + '/privacy/. Gemaakt door amergrgic.com — https://amergrgic.com');
  return lines.join('\n') + '\n';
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
  return inlineFonts(minifyStyleBlocks(template.split('{{CARDS}}').join(cards).split('{{ANALYTICS}}').join(analyticsTag()).split('{{CSP}}').join(CSP_BASE).split('{{JSONLD}}').join(jsonLdHub(all))), 'fonts/');
}

function render404(template, all) {
  const links = all.map((club) => {
    const c = counts(club);
    return `    <li class="club" style="--c:${club.theme.accent}">
      <a href="/${club.slug}/">
        <span class="flag flag--${club.theme.flag}" aria-hidden="true"></span>
        <span class="club-text">
          <span class="club-name">${escapeHtml(club.name)}</span>
          <span class="club-meta">${c.spells} periodes · ${c.people} ${escapeHtml(club.rolePlural)}</span>
        </span>
        <span class="club-go" aria-hidden="true">→</span>
      </a>
    </li>`;
  }).join('\n');
  return inlineFonts(minifyStyleBlocks(template.split('{{CLUB_LINKS}}').join(links).split('{{CSP}}').join(CSP_NO_SCRIPT)), '/fonts/');
}

const clubs = loadClubs();
const pageTemplate = read(path.join(SRC_DIR, 'page.template.html'));
const hubTemplate = read(path.join(SRC_DIR, 'hub.template.html'));

const appMatch = pageTemplate.match(/<script>\n([\s\S]*?)<\/script>/);
if (!appMatch) throw new Error('app script not found in page template');
const appSource = minifyJs(appMatch[1]);
if (!appSource.includes('var CLUB = window.CLUB;')) throw new Error('app script does not read window.CLUB');
const appHash = crypto.createHash('sha1').update(appSource).digest('hex').slice(0, 8);
const appFile = `app.${appHash}.js`;

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const club of clubs) {
  const { html, counts: c } = renderClub(pageTemplate, club, clubs);
  const dir = path.join(DIST, club.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`built ${club.slug}/index.html — ${c.people} ${club.rolePlural} / ${c.spells} periodes (${c.interim} interim)`);
}

fs.writeFileSync(path.join(DIST, appFile), appSource);
fs.writeFileSync(path.join(DIST, 'index.html'), renderHub(hubTemplate, clubs));

// privacy statement (static, no analytics script)
fs.mkdirSync(path.join(DIST, 'privacy'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'privacy', 'index.html'), inlineFonts(minifyStyleBlocks(read(path.join(SRC_DIR, 'privacy.template.html')).split('{{CSP}}').join(CSP_NO_SCRIPT).split('{{JSONLD}}').join(jsonLdPrivacy())), '../fonts/'));

// styled 404 page (GitHub Pages serves dist/404.html for unknown paths)
fs.writeFileSync(path.join(DIST, '404.html'), render404(read(path.join(SRC_DIR, '404.template.html')), clubs));

// sitemap + robots
// lastmod comes from each club's "Bijgewerkt op <datum>." line in its source field (bumped by
// scripts/sync.mjs when the data changes), so it reflects real content changes, not the build date.
const MONTHS_FULL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
function lastmodFromSource(source) {
  const m = String(source || '').match(/Bijgewerkt op (\d{1,2}) ([a-z]+) (\d{4})/);
  if (!m) return null;
  const mi = MONTHS_FULL.indexOf(m[2]);
  if (mi === -1) return null;
  return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
}
const clubLastmods = clubs.map((c) => lastmodFromSource(c.source)).filter(Boolean).sort();
const hubLastmod = clubLastmods.length ? clubLastmods[clubLastmods.length - 1] : null;
const urlEntries = [
  { loc: `${SITE}/`, lastmod: hubLastmod },
  ...clubs.map((c) => ({ loc: `${SITE}/${c.slug}/`, lastmod: lastmodFromSource(c.source) })),
  { loc: `${SITE}/privacy/`, lastmod: null },
];
fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urlEntries.map((e) => `  <url><loc>${e.loc}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}</url>`).join('\n') +
  '\n</urlset>\n');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);

// AI-agent discovery (https://llmstxt.org): generated from the data on every build
fs.writeFileSync(path.join(DIST, 'llms.txt'), llmsTxt(clubs));
fs.writeFileSync(path.join(DIST, 'llms-full.txt'), llmsFull(clubs));

// favicon, apple-touch icon, web manifest and per-club flag icons
for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'site.webmanifest']) {
  const src = path.join(SRC_DIR, 'assets', f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(DIST, f));
}
const fontsDir = path.join(SRC_DIR, 'assets', 'fonts');
if (fs.existsSync(fontsDir)) {
  fs.mkdirSync(path.join(DIST, 'fonts'), { recursive: true });
  for (const f of fs.readdirSync(fontsDir)) fs.copyFileSync(path.join(fontsDir, f), path.join(DIST, 'fonts', f));
  console.log(`copied ${fs.readdirSync(fontsDir).length} font assets`);
}
const iconsDir = path.join(SRC_DIR, 'assets', 'icons');
if (fs.existsSync(iconsDir)) {
  fs.mkdirSync(path.join(DIST, 'icons'), { recursive: true });
  for (const f of fs.readdirSync(iconsDir)) fs.copyFileSync(path.join(iconsDir, f), path.join(DIST, 'icons', f));
  console.log(`copied ${fs.readdirSync(iconsDir).length} icon assets`);
}

// static assets (og images)
const ogDir = path.join(SRC_DIR, 'assets', 'og');
if (fs.existsSync(ogDir)) {
  fs.mkdirSync(path.join(DIST, 'og'), { recursive: true });
  for (const f of fs.readdirSync(ogDir)) {
    fs.copyFileSync(path.join(ogDir, f), path.join(DIST, 'og', f));
  }
  console.log(`copied ${fs.readdirSync(ogDir).length} og assets`);
}

console.log(`built hub + ${clubs.length} club pages + privacy + 404 into dist/`);
