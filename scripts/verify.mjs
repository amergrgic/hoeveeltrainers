#!/usr/bin/env node
// Data + template checks. No dependencies; run: node scripts/verify.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const check = (cond, msg) => { if (!cond) fail.push(msg); };
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

// Expected totals + reference counts per club live in scripts/expected.json (rewritten by
// scripts/sync.mjs when the automatic coach sync appends a new period). Rule: a period counts if it
// overlaps any month from birth to the fixed peildatum (2026-12); people are grouped by person id.
const EXPECT = JSON.parse(read('scripts/expected.json'));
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
    if (ok) check(r[0].length <= 60 && !/[<>\u0000-\u001f]/.test(r[0]), `${slug}: row ${i} name has invalid characters or is too long: ${JSON.stringify(r[0])}`);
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
  '{{JSONLD}}', '{{FAQ_HTML}}', '{{COACHES_HTML}}', '{{EXPLAIN_ALL}}', '{{NUM_PEOPLE}}', '{{NUM_SPELLS}}', '{{FOOT_COUNT}}', '{{SLUG}}', '{{CSP}}', '{{APP_SRC}}']) {
  check(tpl.includes(token), `page template missing token ${token}`);
}
for (const marker of ['id="dob"', 'id="dobField"', 'id="dob2"', 'id="dob2Field"', 'id="name2"', 'id="cmpToggle"', 'id="compareFields"', 'id="compareGrid"', 'id="cmpLanes"', 'id="laneA"', 'id="laneB"', 'id="dateSheet"', 'id="selDay"', 'id="selMonth"', 'id="selYear"', 'id="dateOk"', 'id="storyBtn"', 'id="sheet"', 'id="shareBtn"', 'href="../privacy/"', 'lang="nl"', 'id="faq"',
                      'id="shareSheet"', 'id="shWhatsapp"', 'id="shX"', 'id="shFacebook"', 'id="shLinkedin"', 'id="shReddit"', 'id="shTelegram"', 'id="shEmail"', 'id="shareCopy"', 'id="shareNative"']) {
  check(tpl.includes(marker), `page template missing marker: ${marker}`);
}
check(tpl.includes('<script>window.CLUB = {{CLUB_JSON}};</script>'), 'page template: CLUB data script missing');
check(/<script\b[^>]*\bsrc="{{APP_SRC}}"[^>]*\bdefer\b[^>]*>\s*<\/script>/.test(tpl) ||
      /<script\b[^>]*\bdefer\b[^>]*\bsrc="{{APP_SRC}}"[^>]*>\s*<\/script>/.test(tpl),
  'page template: APP_SRC script tag with defer attribute missing');
const inlineScripts = [...tpl.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/\bsrc=/.test(m[1]));
check(inlineScripts.length === 1 && inlineScripts[0][2].includes('window.CLUB = {{CLUB_JSON}};'),
  'page template should contain only the inline CLUB config script (app JS lives in src/app/*.js)');
check(tpl.includes('http-equiv="Content-Security-Policy"'), 'page template missing CSP meta');
check(tpl.includes('name="referrer"'), 'page template missing referrer meta');
check(read('src/hub.template.html').includes('{{JSONLD}}'), 'hub template missing {{JSONLD}}');
check(read('src/privacy.template.html').includes('{{JSONLD}}'), 'privacy template missing {{JSONLD}}');
check(read('src/hub.template.html').includes('{{CARDS}}'), 'hub template missing {{CARDS}}');
check(read('src/hub.template.html').includes('{{ANALYTICS}}'), 'hub template missing {{ANALYTICS}}');
check(read('src/404.template.html').includes('{{CLUB_LINKS}}'), '404 template missing {{CLUB_LINKS}}');
check(read('src/hub.template.html').includes('site.webmanifest'), 'hub template missing manifest link');
for (const f of ['src/page.template.html', 'src/hub.template.html', 'src/privacy.template.html', 'src/404.template.html']) {
  check(!read(f).includes('fonts.googleapis') && !read(f).includes('fonts.gstatic'), `${f}: still references Google Fonts`);
  check(read(f).includes('fonts.css'), `${f}: missing local fonts.css link`);
}
check(read('src/404.template.html').includes('/apple-touch-icon.png'), '404 template missing apple-touch-icon');
check(existsSync(path.join(ROOT, 'scripts/freshness.mjs')), 'scripts/freshness.mjs missing');
check(existsSync(path.join(ROOT, 'scripts/sync.mjs')), 'scripts/sync.mjs missing');
check(existsSync(path.join(ROOT, 'scripts/expected.json')), 'scripts/expected.json missing');
check(existsSync(path.join(ROOT, '.github/workflows/sync.yml')), 'sync workflow missing');
check(existsSync(path.join(ROOT, '.github/workflows/freshness.yml')), 'freshness workflow missing');

// Client app source checks (src/app/*.js concatenated with src/shared/core.mjs by build.mjs)
const appDir = path.join(ROOT, 'src/app');
const appFiles = existsSync(appDir) ? readdirSync(appDir).filter((f) => f.endsWith('.js')).sort() : [];
check(appFiles.length >= 5, `src/app must contain at least 5 JS files, found ${appFiles.length}`);
const corePath = path.join(ROOT, 'src/shared/core.mjs');
const coreText = existsSync(corePath) ? readFileSync(corePath, 'utf8') : '';
check(coreText.length > 0, 'src/shared/core.mjs missing');
const appText = [coreText].concat(appFiles.map((f) => read(`src/app/${f}`))).join('\n');
for (const marker of ['var CLUB = window.CLUB;', 'function renderStoryCanvas', 'function renderCompareCanvas', 'function compareFacts', 'function buildLane', 'function explainText', 'function drawFlag', 'function shareLinks']) {
  check(appText.includes(marker), `app source missing marker: ${marker}`);
}
for (const name of ['DASH', 'rowsFromStints', 'windowModel', 'fullModel', 'countsOf', 'parseM', 'fmtM', 'durText', 'endLabelM', 'spellMonthsM', 'findCurrentSpell']) {
  check(new RegExp('export\\s+(?:function|const)\\s+' + name + '\\b').test(coreText), `src/shared/core.mjs missing export ${name}`);
}
check(!/\.innerHTML\b/.test(appText), 'app/core source still uses .innerHTML (DOM refactor incomplete)');
for (const marker of ["track(isCompare ? 'vergelijking' : 'berekening', calcProps)", "track('verhaal')", "track('delen')", "track('verhaal-delen')", "track('delen-kopie')", "track('delen-' + $(id).getAttribute('data-net'))"]) {
  check(appText.includes(marker), `app source missing analytics event ${marker}`);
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
      check(html.includes('window.CLUB = '), `${p}: CLUB config not embedded`);
      const appM = html.match(/<script src="\.\.\/(app\.[0-9a-f]{8}\.js)" defer><\/script>/);
      check(!!appM, `${p}: hashed app.js script tag missing`);
      if (appM) {
        check(existsSync(path.join(ROOT, 'dist', appM[1])), `${p}: ${appM[1]} missing in dist`);
        if (existsSync(path.join(ROOT, 'dist', appM[1]))) {
          const appSrc = read(`dist/${appM[1]}`);
          try { new vm.Script(appSrc); } catch (e) { fail.push(`${p}: ${appM[1]} syntax error: ${e.message}`); }
          check(appSrc.includes('var CLUB = window.CLUB;'), `${p}: app.js does not read window.CLUB`);
          check(appSrc.includes('cohortBand(') && appSrc.includes('countBand(') && appSrc.includes("mode: isCompare ? 'compare' : 'single'"), `${p}: app.js missing coarse Umami event bands`);
          check(!appSrc.includes('{{'), `${p}: app.js has unresolved tokens`);
        }
      }
      check(!html.includes("'use strict';"), `${p}: app script still inlined in page`);
      check(html.includes(`rel="canonical" href="https://hoeveeltrainers.nl/${slug}/"`), `${p}: canonical wrong`);
      check(html.includes(`https://hoeveeltrainers.nl/og/${slug}.png`), `${p}: og:image wrong`);
      check(html.includes(`../icons/favicon-${slug}.svg`) && html.includes(`../icons/apple-touch-${slug}.png`), `${p}: club icon links missing`);
      check(html.includes("url('../fonts/barlow-400-latin.woff2')") && html.includes('@font-face') && !html.includes('fonts.googleapis'), `${p}: inline @font-face missing`);
      check(!html.includes('fonts.css" rel="stylesheet"'), `${p}: fonts.css still loaded as separate stylesheet`);
      const cspM = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
      check(!!cspM, `${p}: CSP meta missing`);
      if (cspM) {
        const inlineM = html.match(/<script>(window\.CLUB = [\s\S]*?)<\/script>/);
        check(!!inlineM, `${p}: inline CLUB script missing for CSP hash`);
        if (inlineM) {
          const hash = crypto.createHash('sha256').update(inlineM[1]).digest('base64');
          check(cspM[1].includes(`'sha256-${hash}'`), `${p}: CSP hash does not match inline CLUB script`);
        }
        const ss = (cspM[1].match(/script-src[^;]*/) || [''])[0];
        check(ss.includes("'self'") && ss.includes('https://analytics.amergrgic.com') && ss.includes("'sha256-") && !ss.includes('unsafe-inline'), `${p}: CSP script-src wrong: ${ss}`);
        check(cspM[1].includes("object-src 'none'") && cspM[1].includes("base-uri 'none'"), `${p}: CSP missing hardening directives`);
        check(!cspM[1].includes('frame-ancestors'), `${p}: frame-ancestors in meta CSP (ignored by browsers, logs a console error)`);
      }
      check(!html.includes('aria-label="Terug naar alle clubs"'), `${p}: masthead aria-label overrides its visible text (WCAG 2.5.3)`);
      check(html.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'), `${p}: referrer meta missing`);
      check(html.includes('<style>') && html.includes('--paper:') && html.includes('.coach{'), `${p}: CSS minification broke styles`);
      check(!/<style>[\s\S]*?\/\*/.test(html), `${p}: CSS comments left in output`);
      check(existsSync(path.join(ROOT, `dist/icons/favicon-${slug}.svg`)) && existsSync(path.join(ROOT, `dist/icons/apple-touch-${slug}.png`)), `${p}: club icon files missing`);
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
  check(hubHtml.includes('https://pca.st/episode/3612d4d6-669d-4a9f-966f-7ad694132b62'), 'hub is missing the Dick Voormekaar Podcast credit link');
  const hubLdM = hubHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  check(!!hubLdM, 'hub JSON-LD missing');
  if (hubLdM) {
    try {
      const ld = JSON.parse(hubLdM[1]);
      const types = (ld['@graph'] || []).map((g) => g['@type']);
      check(['WebSite', 'WebPage', 'ItemList'].every((t) => types.includes(t)), 'hub JSON-LD types wrong: ' + types);
      const list = (ld['@graph'] || []).find((g) => g['@type'] === 'ItemList');
      const urls = list ? list.itemListElement.map((it) => it.url) : [];
      check(urls.length === dataFiles.length && dataFiles.every((s) => urls.includes(`https://hoeveeltrainers.nl/${s}/`)), 'hub ItemList club URLs wrong');
    } catch (e) { fail.push('hub JSON-LD invalid: ' + e.message); }
  }
  for (const f of ['llms.txt', 'llms-full.txt']) check(existsSync(path.join(ROOT, 'dist', f)), `missing dist/${f}`);
  if (existsSync(path.join(ROOT, 'dist/llms.txt'))) {
    const lt = read('dist/llms.txt');
    check(lt.startsWith('# hoeveeltrainers.nl\n'), 'llms.txt heading wrong');
    for (const slug of dataFiles) check(lt.includes(`https://hoeveeltrainers.nl/${slug}/`), `llms.txt missing ${slug}`);
    check(lt.includes('/privacy/') && lt.includes('/llms-full.txt'), 'llms.txt missing links');
  }
  if (existsSync(path.join(ROOT, 'dist/llms-full.txt'))) {
    const lf = read('dist/llms-full.txt');
    for (const slug of dataFiles) {
      const c = clubs[slug], e = EXPECT[slug];
      check(lf.includes(`## ${c.name}`), `llms-full.txt missing ${c.name}`);
      if (e) {
        check(lf.includes(`${e.people} verschillende ${c.rolePlural} in ${e.spells} periodes`), `llms-full.txt missing summary for ${slug}`);
        check(lf.includes(`| ${e.first[0]} |`), `llms-full.txt missing first row for ${slug}`);
        check(lf.includes(c.stints[c.stints.length - 1][0]), `llms-full.txt missing last coach for ${slug}`);
      }
    }
  }
  check(existsSync(path.join(ROOT, 'dist/privacy/index.html')), 'missing built page dist/privacy/index.html');
  if (existsSync(path.join(ROOT, 'dist/privacy/index.html'))) {
    const pv = read('dist/privacy/index.html');
    check(pv.includes('Privacyverklaring') && pv.includes('geen cookies') && pv.includes('leeftijdsblok van vijf jaar'), 'privacy page content incomplete');
    check(/<script type="application\/ld\+json">[\s\S]*?Privacyverklaring[\s\S]*?<\/script>/.test(pv), 'privacy page JSON-LD missing');
    check(!pv.includes('data-website-id'), 'privacy page should not load analytics');
  }
  check(existsSync(path.join(ROOT, 'dist/404.html')), 'missing dist/404.html');
  if (existsSync(path.join(ROOT, 'dist/404.html'))) {
    const nf = read('dist/404.html');
    check(nf.includes('404') && nf.includes('noindex'), '404 page incomplete');
    check(!nf.includes('{{'), '404 page has unresolved tokens');
    for (const slug of dataFiles) check(nf.includes(`href="/${slug}/"`), `404 page missing link to /${slug}/`);
  }
  for (const f of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'site.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png']) {
    check(existsSync(path.join(ROOT, 'dist', f)), `missing dist/${f}`);
  }
  check(existsSync(path.join(ROOT, 'dist/fonts/fonts.css')), 'missing dist/fonts/fonts.css');
  if (existsSync(path.join(ROOT, 'dist/fonts/fonts.css'))) {
    const fcss = read('dist/fonts/fonts.css');
    const urls = [...fcss.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
    check(urls.length >= 10, 'fonts.css has too few font files');
    for (const u of urls) check(existsSync(path.join(ROOT, 'dist/fonts', u)), `missing font file ${u}`);
    check(fcss.includes("font-family: 'Barlow Condensed'") && fcss.includes("font-family: 'Barlow'"), 'fonts.css families missing');
  }
  check(read('dist/index.html').includes("url('fonts/barlow-400-latin.woff2')"), 'hub missing inline @font-face');
  check(read('dist/404.html').includes("url('/fonts/barlow-400-latin.woff2')"), '404 missing inline @font-face');
  check(read('dist/privacy/index.html').includes("url('../fonts/barlow-400-latin.woff2')"), 'privacy missing inline @font-face');
  if (existsSync(path.join(ROOT, 'dist/site.webmanifest'))) {
    try {
      const mf = JSON.parse(read('dist/site.webmanifest'));
      check(mf.icons && mf.icons.length === 2 && mf.icons.every((i) => existsSync(path.join(ROOT, 'dist', i.src.replace(/^\//, '')))), 'manifest icons missing');
    } catch (e) { fail.push('site.webmanifest invalid: ' + e.message); }
  }
  check(read('dist/index.html').includes('href="site.webmanifest"') && read('dist/index.html').includes('href="favicon.svg"'), 'hub missing icon links');
  const hubCsp = (read('dist/index.html').match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';
  check(hubCsp.includes("script-src 'self' https://analytics.amergrgic.com;") && !hubCsp.includes('sha256-'), 'hub CSP wrong');
  check(!hubCsp.includes('frame-ancestors'), 'hub CSP must not include frame-ancestors in meta');
  for (const [label, file] of [['privacy', 'dist/privacy/index.html'], ['404', 'dist/404.html']]) {
    const h = read(file);
    check(h.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'), `${label} referrer meta missing`);
    const c = (h.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';
    check(c.includes("script-src 'none'"), `${label} CSP should disable scripts`);
    check(!c.includes('frame-ancestors'), `${label} CSP must not include frame-ancestors in meta`);
  }
  const sm = read('dist/sitemap.xml');
  const MNL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const srcDate = (src) => {
    const m = String(src || '').match(/Bijgewerkt op (\d{1,2}) ([a-z]+) (\d{4})/);
    const mi = m ? MNL.indexOf(m[2]) : -1;
    return m && mi !== -1 ? `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}` : null;
  };
  const lm = [];
  for (const slug of dataFiles) {
    check(sm.includes(`https://hoeveeltrainers.nl/${slug}/`), `sitemap missing ${slug}`);
    const d = srcDate(clubs[slug].source);
    check(!!d, `${slug}: cannot derive lastmod from source`);
    if (d) {
      lm.push(d);
      check(sm.includes(`<loc>https://hoeveeltrainers.nl/${slug}/</loc><lastmod>${d}</lastmod>`), `${slug}: sitemap lastmod should be ${d}`);
    }
  }
  lm.sort();
  check(sm.includes(`<loc>https://hoeveeltrainers.nl/</loc><lastmod>${lm[lm.length - 1]}</lastmod>`), `hub sitemap lastmod should be ${lm[lm.length - 1]}`);
  check(sm.includes('<loc>https://hoeveeltrainers.nl/privacy/</loc></url>'), 'privacy sitemap entry should have no lastmod');
  check(!/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sm.split('\n').filter((l) => l.includes('privacy')).join('')), 'privacy sitemap entry has a lastmod');
}

if (fail.length) {
  console.error('FAIL\n- ' + fail.join('\n- '));
  process.exit(1);
}
const summary = dataFiles.map((s) => `${s} ${clubs[s].stints.length}p/${new Set(clubs[s].stints.map((r) => r[1])).size}c`).join(', ');
console.log(`ok: ${summary}; templates clean, app source valid, reference counts match`);
