#!/usr/bin/env node
// Data + template checks. No dependencies; run: node scripts/verify.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const check = (cond, msg) => { if (!cond) fail.push(msg); };
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

// Expected totals + reference counts per club, mirroring the page's rule: a period counts if it
// overlaps any month from birth to the fixed peildatum (2026-12); people are grouped by person id.
const EXPECT = {
  feyenoord: {
    people: 58, spells: 72, interim: 20, first: ['Bill Julian', '1921-05'], ongoing: ['Sipke Hulshoff', true],
    refs: [['1921-05-01', 58, 72, 20], ['1950-01-01', 48, 60, 17], ['1970-01-01', 38, 48, 17],
           ['1990-06-15', 25, 32, 12], ['2000-01-01', 19, 23, 7], ['2020-01-01', 7, 7, 2]],
  },
  ajax: {
    people: 61, spells: 79, interim: 21, first: ['John Kirwan', '1910-09'], ongoing: ['Míchel', false],
    refs: [['1910-09-01', 61, 79, 21], ['1950-01-01', 52, 67, 20], ['1970-01-01', 42, 52, 19],
           ['1990-06-15', 28, 30, 10], ['2000-01-01', 25, 27, 10], ['2020-01-01', 10, 11, 5]],
  },
  psv: {
    people: 44, spells: 54, interim: 7, first: ['Kees Mijnders sr.', '1914-07'], ongoing: ['Peter Bosz', false],
    refs: [['1914-07-01', 44, 54, 7], ['1950-01-01', 34, 43, 7], ['1970-01-01', 23, 31, 7],
           ['1990-06-15', 19, 25, 7], ['2000-01-01', 15, 18, 6], ['2020-01-01', 5, 5, 2]],
  },
  oranje: {
    people: 45, spells: 63, interim: 11, first: ['Cees van Hasselt', '1905-04'], ongoing: ['Xavi Hernández', false],
    refs: [['1905-04-01', 45, 63, 11], ['1950-01-01', 31, 46, 7], ['1970-01-01', 24, 37, 7],
           ['1990-06-15', 15, 21, 3], ['2000-01-01', 12, 16, 2], ['2020-01-01', 5, 6, 1]],
  },
};
const FIELDS = ['slug', 'name', 'masthead', 'role', 'rolePlural', 'unit1', 'unit2', 'team', 'since', 'sinceText',
                'range', 'h1', 'lede', 'title', 'description', 'source', 'storySource', 'cta'];
const FLAGS = new Set(['halved', 'ajax', 'psv', 'oranje']);
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const pm = (s) => { const [y, mo] = s.slice(0, 7).split('-').map(Number); return y * 12 + mo - 1; };

const dataFiles = readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json') && f !== 'site.json').map((f) => f.replace(/\.json$/, ''));
const siteCfg = JSON.parse(read('data/site.json'));
const umami = siteCfg.umami || {};
check(typeof umami.src === 'string' && umami.src.startsWith('https://'), 'site.json: umami.src must be an https URL');
check(typeof umami.domains === 'string' && umami.domains.length > 0, 'site.json: umami.domains missing');
check(umami.websiteId === '' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(umami.websiteId),
  `site.json: umami.websiteId is not a UUID or empty ("${umami.websiteId}")`);
check(dataFiles.length >= 4, `expected at least 4 clubs, found ${dataFiles.length}`);

const clubs = {};
for (const slug of dataFiles) {
  const club = JSON.parse(read(`data/${slug}.json`));
  clubs[slug] = club;
  for (const f of FIELDS) check(typeof club[f] === 'string' && club[f].length > 0, `${slug}: missing field ${f}`);
  check(club.slug === slug, `${slug}: slug field is "${club.slug}"`);
  check(club.theme && HEX.test(club.theme.accent) && HEX.test(club.theme.accentDark) && HEX.test(club.theme.accentBright),
    `${slug}: theme colours malformed`);
  check(club.theme && FLAGS.has(club.theme.flag), `${slug}: unknown theme.flag "${club.theme && club.theme.flag}"`);
  check(Array.isArray(club.stints) && club.stints.length > 0, `${slug}: stints missing`);
  check(/Bijgewerkt op \d{1,2} (januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december) \d{4}\./.test(club.source),
    `${slug}: source must contain "Bijgewerkt op <datum>." (used by scripts/freshness.mjs)`);
  const rows = club.stints || [];
  const nameById = new Map();
  rows.forEach((r, i) => {
    const ok = Array.isArray(r) && r.length === 5 && typeof r[0] === 'string' && r[0].length > 1 &&
      typeof r[1] === 'string' && /^(pe\d+|fh\d+|[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(r[1]) &&
      YM.test(r[2]) && (r[3] === null || (YM.test(r[3]) && r[2] <= r[3])) && typeof r[4] === 'boolean';
    check(ok, `${slug}: row ${i} malformed: ${JSON.stringify(r)}`);
    if (!ok) return;
    if (nameById.has(r[1])) check(nameById.get(r[1]) === r[0], `${slug}: id ${r[1]} has two names`);
    else nameById.set(r[1], r[0]);
  });
  for (let i = 1; i < rows.length; i++) {
    check(rows[i][2] >= rows[i - 1][2], `${slug}: rows not sorted by start at index ${i} (${rows[i][0]})`);
  }
  const exp = EXPECT[slug];
  if (!exp) { fail.push(`${slug}: no expected counts defined in verify.mjs`); continue; }
  const people = new Set(rows.map((r) => r[1])).size;
  const interim = rows.filter((r) => r[4] === true).length;
  check(rows.length === exp.spells, `${slug}: expected ${exp.spells} periods, got ${rows.length}`);
  check(people === exp.people, `${slug}: expected ${exp.people} distinct people, got ${people}`);
  check(interim === exp.interim, `${slug}: expected ${exp.interim} interim periods, got ${interim}`);
  check(rows[0][0] === exp.first[0] && rows[0][2] === exp.first[1],
    `${slug}: first row should be ${exp.first.join(' ')}, got ${rows[0][0]} ${rows[0][2]}`);
  const ongoing = rows.filter((r) => r[3] === null);
  check(ongoing.length === 1 && ongoing[0][0] === exp.ongoing[0] && ongoing[0][4] === exp.ongoing[1],
    `${slug}: expected one ongoing period (${exp.ongoing[0]}${exp.ongoing[1] ? ', interim' : ''}), got ${JSON.stringify(ongoing)}`);
  for (const [birth, ep, es, ei] of exp.refs) {
    const b = pm(birth), t = pm('2026-12');
    const win = rows.filter((r) => pm(r[2]) <= t && (r[3] === null || pm(r[3]) >= b));
    const gp = new Set(win.map((r) => r[1])).size, gs = win.length, gi = win.filter((r) => r[4] === true).length;
    check(gp === ep && gs === es && gi === ei,
      `${slug}: count for ${birth}: expected ${ep}/${es}/${ei}, got ${gp}/${gs}/${gi}`);
  }
}

// Template checks
const tpl = read('src/page.template.html');
check(!/Feyenoord|feyenoord|hoofdtrainer/i.test(tpl), 'page template still contains club-specific text');
for (const token of ['{{TITLE}}', '{{CLUB_JSON}}', '{{SOURCE}}', '{{FLAG_CLASS}}', '{{MORE}}', '{{ANALYTICS}}',
  '{{JSONLD}}', '{{FAQ_HTML}}', '{{COACHES_HTML}}', '{{EXPLAIN_ALL}}', '{{NUM_PEOPLE}}', '{{NUM_SPELLS}}', '{{FOOT_COUNT}}']) {
  check(tpl.includes(token), `page template missing token ${token}`);
}
for (const marker of ['id="dob"', 'id="dobField"', 'id="dob2"', 'id="dob2Field"', 'id="name2"', 'id="cmpToggle"', 'id="compareFields"', 'id="compareGrid"', 'id="cmpLanes"', 'id="laneA"', 'id="laneB"', 'id="dateSheet"', 'id="selDay"', 'id="selMonth"', 'id="selYear"', 'id="dateOk"', 'id="storyBtn"', 'id="sheet"', 'id="shareBtn"', 'function renderStoryCanvas', 'function renderCompareCanvas', 'function compareFacts', 'function buildLane', 'href="../privacy/"',
                      'function explainText', 'function drawFlag', 'lang="nl"', 'id="faq"']) {
  check(tpl.includes(marker), `page template missing marker: ${marker}`);
}
const script = tpl.match(/<script>\n([\s\S]*)<\/script>/);
check(!!script, 'inline <script> block not found in template');
if (script) {
  try { new vm.Script(script[1].replace('{{CLUB_JSON}}', 'null')); } catch (e) { fail.push('inline JS syntax error: ' + e.message); }
}
check(read('src/hub.template.html').includes('{{CARDS}}'), 'hub template missing {{CARDS}}');
check(read('src/hub.template.html').includes('{{ANALYTICS}}'), 'hub template missing {{ANALYTICS}}');
check(read('src/404.template.html').includes('{{CLUB_LINKS}}'), '404 template missing {{CLUB_LINKS}}');
check(existsSync(path.join(ROOT, 'scripts/freshness.mjs')), 'scripts/freshness.mjs missing');
check(existsSync(path.join(ROOT, '.github/workflows/freshness.yml')), 'freshness workflow missing');
for (const marker of ["track(isCompare ? 'vergelijking' : 'berekening')", "track('verhaal')", "track('delen')", "track('verhaal-delen')"]) {
  check(tpl.includes(marker), `page template missing analytics event ${marker}`);
}

// Built output checks (only when dist/ exists)
if (existsSync(path.join(ROOT, 'dist'))) {
  const hub = read('dist/index.html');
  check(!hub.includes('{{'), 'dist/index.html has unresolved tokens');
  for (const slug of dataFiles) {
    check(hub.includes(`href="${slug}/"`), `hub is missing a link to /${slug}/`);
    const p = `dist/${slug}/index.html`;
    check(existsSync(path.join(ROOT, p)), `missing built page ${p}`);
    if (existsSync(path.join(ROOT, p))) {
      const html = read(p);
      check(!/\{\{[A-Z_]+\}\}/.test(html), `${p}: unresolved tokens`);
      check(html.includes('var CLUB = '), `${p}: CLUB config not embedded`);
      check(html.includes(`rel="canonical" href="https://hoeveeltrainers.nl/${slug}/"`), `${p}: canonical wrong`);
      check(html.includes(`https://hoeveeltrainers.nl/og/${slug}.png`), `${p}: og:image wrong`);
      const exp = EXPECT[slug];
      if (exp) {
        check(html.includes('id="faq"') && html.includes('<h3>'), `${p}: static FAQ missing`);
        const ldM = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        check(!!ldM, `${p}: JSON-LD missing`);
        if (ldM) {
          try {
            const ld = JSON.parse(ldM[1]);
            const types = (ld['@graph'] || []).map((g) => g['@type']);
            check(['FAQPage', 'WebPage', 'BreadcrumbList'].every((t) => types.includes(t)), `${p}: JSON-LD graph types wrong: ${types}`);
            const faq = (ld['@graph'] || []).find((g) => g['@type'] === 'FAQPage');
            check(faq && faq.mainEntity.length >= 4, `${p}: FAQPage has too few questions`);
            const q1 = faq && faq.mainEntity[0] && faq.mainEntity[0].acceptedAnswer && faq.mainEntity[0].acceptedAnswer.text;
            check(!!q1 && q1.includes(`${exp.people} verschillende`), `${p}: FAQ count answer wrong: ${q1}`);
          } catch (e) { fail.push(`${p}: JSON-LD invalid: ${e.message}`); }
        }
        const coachCount = (html.match(/class="coach"/g) || []).length;
        check(coachCount === exp.people, `${p}: prerendered coach list has ${coachCount} rows, expected ${exp.people}`);
        check(html.includes(`id="numPeople">${exp.people}<`), `${p}: prerendered people count missing`);
      }
    }
  }
  const hubHtml = read('dist/index.html');
  for (const [label, h] of [['dist/index.html', hubHtml], ...dataFiles.map((s) => [`dist/${s}/index.html`, read(`dist/${s}/index.html`)])]) {
    if (umami.websiteId) {
      check(h.includes(`data-website-id="${umami.websiteId}"`), `${label}: Umami script missing`);
      check(h.includes('data-domains="hoeveeltrainers.nl"'), `${label}: Umami data-domains missing`);
    } else {
      check(!h.includes('data-website-id'), `${label}: Umami script present without a websiteId`);
    }
  }
  check(hubHtml.includes('href="privacy/"'), 'hub is missing a link to the privacy page');
  check(existsSync(path.join(ROOT, 'dist/privacy/index.html')), 'missing built page dist/privacy/index.html');
  if (existsSync(path.join(ROOT, 'dist/privacy/index.html'))) {
    const pv = read('dist/privacy/index.html');
    check(pv.includes('Privacyverklaring') && pv.includes('geen cookies'), 'privacy page content incomplete');
    check(!pv.includes('data-website-id'), 'privacy page should not load analytics');
  }
  check(existsSync(path.join(ROOT, 'dist/404.html')), 'missing dist/404.html');
  if (existsSync(path.join(ROOT, 'dist/404.html'))) {
    const nf = read('dist/404.html');
    check(nf.includes('404') && nf.includes('noindex'), '404 page incomplete');
    check(!nf.includes('{{'), '404 page has unresolved tokens');
    for (const slug of dataFiles) check(nf.includes(`href="/${slug}/"`), `404 page missing link to /${slug}/`);
  }
  const sm = read('dist/sitemap.xml');
  for (const slug of dataFiles) check(sm.includes(`https://hoeveeltrainers.nl/${slug}/`), `sitemap missing ${slug}`);
  check(sm.includes('https://hoeveeltrainers.nl/privacy/'), 'sitemap missing /privacy/');
}

if (fail.length) {
  console.error('FAIL\n- ' + fail.join('\n- '));
  process.exit(1);
}
const summary = dataFiles.map((s) => `${s} ${clubs[s].stints.length}p/${new Set(clubs[s].stints.map((r) => r[1])).size}c`).join(', ');
console.log(`ok: ${summary}; templates clean, inline JS parses, reference counts match`);
