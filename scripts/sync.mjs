#!/usr/bin/env node
// Automatic coach-change sync for hoeveeltrainers.nl
//
// Fetches the per-club sources and looks at the tail of each trainer list. When a source shows a
// new head coach (or closes the running period) after the last period in data/<club>.json, the
// change is appended automatically and scripts/expected.json is regenerated.
//
// Exit codes:
//   0  = nothing changed
//   10 = changes written (run verify + build)
//   11 = changes written, but some club needs manual review
//   1  = nothing written; manual review / fetch error
// Flags / env:
//   --dry-run             report only, do not write files
//   SYNC_FIXTURES=<dir>   read source files from <dir> instead of fetching (feyenoord.html, ajax.html,
//                         ajax-wiki.txt, psv.html, oranje-wiki.txt)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const EXPECT_PATH = path.join(ROOT, 'scripts', 'expected.json');
const DRY = process.argv.includes('--dry-run');
const FIXTURES = process.env.SYNC_FIXTURES || '';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'nl-NL,nl;q=0.9' };

const now = new Date();
const TODAY_UTC = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
const MONTHS_FULL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const MONTH_INDEX = {
  januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6, juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12,
  jan: 1, feb: 2, mrt: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12,
};

const ym = (y, m) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;

const NAMED_ENTITIES = {
  nbsp: ' ', ndash: '\u2013', mdash: '\u2014', quot: '"', apos: "'", lt: '<', gt: '>', amp: '&',
  iacute: 'í', Iacute: 'Í', eacute: 'é', Eacute: 'É', aacute: 'á', Aacute: 'Á', oacute: 'ó', Oacute: 'Ó',
  uacute: 'ú', Uacute: 'Ú', yacute: 'ý', agrave: 'à', egrave: 'è', ograve: 'ò', ugrave: 'ù',
  auml: 'ä', euml: 'ë', iuml: 'ï', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü',
  acirc: 'â', ecirc: 'ê', ocirc: 'ô', ucirc: 'û', icirc: 'î', ntilde: 'ñ', ccedil: 'ç', Ccedil: 'Ç',
  szlig: 'ß', aring: 'å', oslash: 'ø', aelig: 'æ', Aring: 'Å', Oslash: 'Ø',
};
function decodeHtml(s) {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-zA-Z]+);/g, (m, name) => (name in NAMED_ENTITIES ? NAMED_ENTITIES[name] : m));
}
const stripTags = (s) => decodeHtml(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const normName = (n) => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const slugify = (n) => normName(n).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'trainer';
const dutchDate = (d) => `${d.getUTCDate()} ${MONTHS_FULL[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

function fixture(name) {
  if (!FIXTURES) return null;
  const p = path.join(FIXTURES, name);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
async function fetchText(url, headers = HEADERS) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers, redirect: 'follow' });
      if (res.ok) return await res.text();
      lastErr = new Error(`HTTP ${res.status} voor ${url}`);
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) { lastErr = e; }
    if (attempt < 3) await sleep(attempt * 2000);
  }
  throw lastErr;
}
// Wikimedia asks for a descriptive User-Agent with contact info.
const WIKI_HEADERS = { 'User-Agent': 'hoeveeltrainers-sync/1.0 (https://hoeveeltrainers.nl; amer@grgic.nl)', Accept: 'application/json' };
async function fetchWiki(title) {
  const url = 'https://nl.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&page=' + encodeURIComponent(title);
  const txt = await fetchText(url, WIKI_HEADERS);
  const data = JSON.parse(txt);
  if (!data.parse || !data.parse.wikitext) throw new Error('onverwacht Wikipedia-antwoord voor ' + title);
  return data.parse.wikitext['*'];
}

// ---- date helpers ----
function parseNLDatePart(text, isEnd) {
  const t = String(text).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!t || t === 'heden' || t === 'nu') return null;
  if (/^zomer\b/.test(t)) {
    const m = t.match(/(\d{4})/);
    return m ? ym(+m[1], isEnd ? 6 : 7) : null;
  }
  const m = t.match(/([a-z]+)\s+(\d{4})$/);
  if (!m) return null;
  const mi = MONTH_INDEX[m[1]];
  return mi ? ym(+m[2], mi) : null;
}
function dmyToYM(s) {
  const m = String(s).trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? ym(+m[3], +m[2]) : null;
}
function dmyToDate(s) {
  const m = String(s).trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
}

// ---- wikitext helpers (same table parsing rules as the original curation) ----
function stripWiki(s) {
  let t = String(s);
  t = t.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  t = t.replace(/\{\{[^{}]*\}\}/g, '');
  t = t.replace(/<small>([\s\S]*?)<\/small>/g, ' $1 ');
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]]+)\]\]/g, '$1');
  t = t.replace(/''+/g, '');
  return decodeHtml(t);
}
function parseWikiRows(tbl) {
  const out = [];
  const rawRows = tbl.split('\n|-').slice(1);
  for (let raw of rawRows) {
    raw = raw.replace(/^\n+|\n+$/g, '');
    if (!raw.trim()) continue;
    const norm = raw.replace(/\|\|/g, '\n|');
    const cells = [];
    let cur = null;
    for (const line of norm.split('\n')) {
      if (line.startsWith('|') && !line.startsWith('|}')) {
        if (cur !== null) cells.push(cur.trim());
        cur = line.slice(1);
      } else {
        cur = (cur === null ? '' : cur) + '\n' + line;
      }
    }
    if (cur !== null) cells.push(cur.trim());
    out.push(cells.map((c) => c.replace(/^rowspan\s*=\s*"?\d+"?\s*\|/i, '').trim()));
  }
  return out;
}

// ---- per-club parsers: return spells in chronological order: { name, start, end|null, interim } ----
function parseFeyenoord(html) {
  const out = [];
  const itemRe = /<li[^>]*class="coach-item[^"]*"[^>]*id="trainer-\d+"[^>]*>([\s\S]*?)<\/li>/g;
  let m;
  while ((m = itemRe.exec(html))) {
    const body = m[1];
    const role = ((body.match(/class="coach-role[^"]*">([^<]+)</) || [])[1] || '').trim();
    const nameM = body.match(/<h3><a[^>]*>([\s\S]*?)<\/a>/);
    if (!nameM) continue;
    const name = stripTags(nameM[1]);
    if (!name || /^spelers/i.test(name) || /spelerscommissie/i.test(role)) continue;
    const dates = decodeHtml(((body.match(/class="coach-dates">([^<]+)</) || [])[1] || '')).trim();
    const parts = dates.split(/\s+[\u2013-]\s+/);
    if (parts.length < 2) continue;
    const start = parseNLDatePart(parts[0], false);
    if (!start) continue;
    const end = /heden|\bnu\b/i.test(parts[1]) ? null : parseNLDatePart(parts[1], true);
    out.push({ name, start, end, interim: role.toLowerCase() !== 'hoofdtrainer' });
  }
  return out.reverse(); // source lists newest first
}

function parsePsv(html) {
  // The page has several tables (presidents, directors, head coaches); only the rows after the
  // "Hoofdcoaches" heading with a "year - year" period belong to the coach list.
  const idx = html.lastIndexOf('Hoofdcoaches');
  const section = idx === -1 ? html : html.slice(idx);
  const out = [];
  const rowRe = /<tr>\s*<td>\s*([^<]+?)\s*<\/td>\s*<td>\s*([^<]+?)\s*<\/td>/g;
  let m;
  while ((m = rowRe.exec(section))) {
    const rawName = decodeHtml(m[1]).trim();
    const period = decodeHtml(m[2]).trim();
    if (!/^\d{4}(\s*\([a-z]{3}\))?\s*-\s*(\d{4}(\s*\([a-z]{3}\))?|Heden)$/i.test(period)) continue;
    const interim = /\(a\.i\.\)/i.test(rawName);
    const name = rawName.replace(/\(a\.i\.\)/i, '').replace(/\s+/g, ' ').trim();
    const [a, b] = period.split(/\s*-\s*/);
    const side = (s, isEnd) => {
      if (/heden/i.test(s)) return null;
      const mm = s.match(/^(\d{4})(?:\s*\(([a-z]{3})\))?$/i);
      if (!mm) return null;
      if (mm[2]) return ym(+mm[1], MONTH_INDEX[mm[2].toLowerCase()]);
      return ym(+mm[1], isEnd ? 6 : 7);
    };
    const start = side(a, false);
    if (!start) continue;
    out.push({ name, start, end: side(b, true), interim });
  }
  return out; // oldest first
}

function parseAjax(html) {
  const out = [];
  const rowRe = /<tr>\s*<td class="leftalign"><a href="\/nl\/trainer\/[^"]+"[^>]*>([\s\S]*?)<\/a><\/td>\s*<td class="rightalign">([^<]+)<\/td>\s*<td class="rightalign">([^<]+)<\/td>/g;
  let m;
  while ((m = rowRe.exec(html))) {
    const name = stripTags(m[1]);
    const start = dmyToYM(m[2]);
    const endDate = dmyToDate(m[3]);
    if (!name || !start) continue;
    const end = endDate && endDate > TODAY_UTC ? null : dmyToYM(m[3]);
    out.push({ name, start, end, interim: undefined }); // interim comes from the Wikipedia list
  }
  return out.reverse(); // HTML lists newest first
}

function parseAjaxWiki(wt) {
  // Map normalized name -> interim flag of the most recent season row that mentions the trainer.
  const map = new Map();
  const i = wt.indexOf('{|');
  const j = i === -1 ? -1 : wt.indexOf('|}', i);
  if (i === -1 || j === -1) return map;
  const rows = parseWikiRows(wt.slice(i, j));
  let season = '';
  for (const cells of rows) {
    if (!cells.length) continue;
    let trainerCell;
    if (/^\d{4}\/\d{2}$/.test(cells[0].trim())) { season = cells[0].trim(); trainerCell = cells[1] || ''; }
    else trainerCell = cells[0];
    const interimCell = /\(a\.i\.\)|\(ad interim\)|\(interim\)/i.test(trainerCell);
    let txt = stripWiki(trainerCell).replace(/\(a\.i\.\)|\(ad interim\)|\(interim\)/gi, '');
    txt = txt.replace(/\(tot [^)]*\)/gi, '');
    const parts = txt.split(/\n| en |,/).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) {
      if (!/[A-Za-zÀ-ÿ]/.test(p)) continue;
      const key = normName(p);
      const prev = map.get(key);
      if (!prev || season >= prev.season) map.set(key, { interim: interimCell, season });
    }
  }
  return map;
}

function parseOranje(wt) {
  const i = wt.indexOf('{|');
  const j = i === -1 ? -1 : wt.indexOf('|}', i);
  if (i === -1 || j === -1) throw new Error('geen tabel gevonden in de Wikipedia-bron');
  const rows = parseWikiRows(wt.slice(i, j));
  const out = [];
  for (const cells of rows) {
    if (cells.length < 3) continue;
    const start = dmyToYM(cells[0].trim());
    if (!start) continue; // header / non-date row
    const tot = cells[1].trim();
    const end = /heden/i.test(tot) ? null : (tot ? dmyToYM(tot) : start);
    const links = [...cells[2].matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)]
      .filter((x) => !/^(Bestand|File|Image):/i.test(x[1]));
    let name = '';
    if (links.length) { const last = links[links.length - 1]; name = (last[2] || last[1]).trim(); }
    else name = stripTags(cells[2]);
    if (!name) continue;
    const note = cells.slice(3).map(stripWiki).join(' ').trim();
    const interim = /interim/i.test(note) || /^vervanging/i.test(note);
    out.push({ name, start, end, interim });
  }
  return out; // chronological
}

async function getSourceSpells(club) {
  if (club.slug === 'feyenoord') {
    const html = fixture('feyenoord.html') ?? await fetchText('https://feyenoordhistorie.nl/trainers/');
    return parseFeyenoord(html);
  }
  if (club.slug === 'ajax') {
    const html = fixture('ajax.html') ?? await fetchText('https://www.afc-ajax.info/nl/overzicht/trainers');
    const spells = parseAjax(html);
    const wt = fixture('ajax-wiki.txt') ?? await fetchWiki('Lijst van trainers van Ajax (mannen)');
    const wiki = parseAjaxWiki(wt);
    for (const s of spells) {
      const w = wiki.get(normName(s.name));
      s.interim = w ? w.interim : null; // null = nog niet in de Wikipedia-lijst
    }
    return spells;
  }
  if (club.slug === 'psv') {
    const html = fixture('psv.html') ?? await fetchText('https://www.psv.nl/club/historie/voorzitters-hoofdcoaches');
    return parsePsv(html);
  }
  if (club.slug === 'oranje') {
    const wt = fixture('oranje-wiki.txt') ?? await fetchWiki('Lijst van coaches van het Nederlands voetbalelftal (mannen)');
    return parseOranje(wt);
  }
  throw new Error(`geen bron bekend voor ${club.slug}`);
}

// ---- change detection ----
function analyzeClub(club, parsed) {
  const rows = club.stints;
  const last = rows[rows.length - 1];
  const report = { club: club.slug, status: 'same', notes: [] };
  if (!parsed || !parsed.length) { report.status = 'review'; report.notes.push('bron leverde geen trainers op'); return report; }
  let idx = -1;
  for (let i = parsed.length - 1; i >= 0; i--) {
    if (normName(parsed[i].name) === normName(last[0]) && parsed[i].start === last[2]) { idx = i; break; }
  }
  if (idx === -1) {
    report.status = 'review';
    report.notes.push(`laatste periode in data (${last[0]}, ${last[2]}) niet teruggevonden in de bron — is de naam of bron veranderd?`);
    return report;
  }
  const lastParsed = parsed[idx];
  const newSpells = parsed.slice(idx + 1);

  if (last[3] === null) {
    if (newSpells.length === 0) {
      if (lastParsed.end !== null) {
        report.status = 'review';
        report.notes.push(`de bron geeft de lopende periode (${last[0]}) een einddatum (${lastParsed.end}) maar heeft nog geen nieuwe ${club.role}`);
        return report;
      }
      report.current = last[0];
      return report;
    }
    if (lastParsed.end === null) {
      report.status = 'review';
      report.notes.push(`nieuwe periode(n) na ${last[0]} maar de bron geeft die periode nog geen einddatum`);
      return report;
    }
    report.close = { index: rows.length - 1, end: lastParsed.end };
  } else {
    if (newSpells.length === 0) { report.current = last[0]; return report; }
    report.status = 'review';
    report.notes.push(`data eindigt met een afgesloten periode (${last[0]} t/m ${last[3]}) maar de bron heeft daarna nog ${newSpells.length} periode(n)`);
    return report;
  }

  const lastNew = newSpells[newSpells.length - 1];
  if (lastNew.end !== null) {
    report.status = 'review';
    report.notes.push(`de laatste nieuwe periode (${lastNew.name}, ${lastNew.start}) heeft in de bron al een einddatum (${lastNew.end}); bron lijkt niet actueel`);
    return report;
  }
  for (const s of newSpells) {
    if (!s.name || !/^\d{4}-(0[1-9]|1[0-2])$/.test(s.start)) {
      report.status = 'review'; report.notes.push(`kon nieuwe periode niet goed lezen: ${JSON.stringify(s)}`); return report;
    }
    const nm = String(s.name).replace(/\s+/g, ' ').trim();
    if (nm.length < 2 || nm.length > 60 || /[<>\u0000-\u001f\u007f]/.test(nm)) {
      report.status = 'review'; report.notes.push(`naam uit de bron ziet er niet goed uit: ${JSON.stringify(s.name)}`); return report;
    }
    s.name = nm;
    if (s.interim === null || s.interim === undefined) {
      report.status = 'review';
      report.notes.push(`interim-status van nieuwe ${club.role} ${s.name} staat nog niet in de bron (Wikipedia nog niet bijgewerkt?) — volgende run opnieuw`);
      return report;
    }
    if (s.start < last[2]) {
      report.status = 'review'; report.notes.push(`nieuwe periode ${s.name} (${s.start}) begint vóór de vorige (${last[2]})`); return report;
    }
  }
  report.status = 'changed';
  report.newSpells = newSpells;
  return report;
}

function applyReport(club, report) {
  const rows = club.stints;
  if (report.close) rows[report.close.index][3] = report.close.end;
  const usedIds = new Set(rows.map((r) => r[1]));
  const nameToId = new Map(rows.map((r) => [r[0], r[1]]));
  for (const s of report.newSpells) {
    let id;
    if (nameToId.has(s.name)) id = nameToId.get(s.name);
    else {
      id = slugify(s.name);
      if (usedIds.has(id)) { let k = 2; while (usedIds.has(`${id}-${k}`)) k++; id = `${id}-${k}`; }
    }
    usedIds.add(id);
    nameToId.set(s.name, id);
    rows.push([s.name, id, s.start, s.end, !!s.interim]);
  }
  const stamp = `Bijgewerkt op ${dutchDate(TODAY_UTC)}.`;
  if (/Bijgewerkt op \d{1,2} [a-z]+ \d{4}\./.test(club.source)) club.source = club.source.replace(/Bijgewerkt op \d{1,2} [a-z]+ \d{4}\./, stamp);
  else club.source = `${club.source.trim()} ${stamp}`;
  return club;
}

function expectedFor(club, refBirths) {
  const rows = club.stints;
  const pm = (s) => { const [y, m] = s.slice(0, 7).split('-').map(Number); return y * 12 + m - 1; };
  const t = pm('2026-12'); // same fixed peildatum as scripts/verify.mjs
  const ongoing = rows.filter((r) => r[3] === null);
  const refs = refBirths.map((birth) => {
    const b = pm(birth);
    const win = rows.filter((r) => pm(r[2]) <= t && (r[3] === null || pm(r[3]) >= b));
    return [birth, new Set(win.map((r) => r[1])).size, win.length, win.filter((r) => r[4] === true).length];
  });
  return {
    people: new Set(rows.map((r) => r[1])).size,
    spells: rows.length,
    interim: rows.filter((r) => r[4] === true).length,
    first: [rows[0][0], rows[0][2]],
    ongoing: ongoing.length === 1 ? [ongoing[0][0], ongoing[0][4]] : null,
    refs,
  };
}

function formatExpected(exp) {
  const arr = (items) => '[' + items.map((x) => JSON.stringify(x)).join(', ') + ']';
  const lines = ['{'];
  const slugs = Object.keys(exp);
  slugs.forEach((slug, si) => {
    const e = exp[slug];
    lines.push(`  ${JSON.stringify(slug)}: {`);
    lines.push(`    "people": ${e.people}, "spells": ${e.spells}, "interim": ${e.interim},`);
    lines.push(`    "first": ${arr(e.first)},`);
    lines.push(`    "ongoing": ${arr(e.ongoing)},`);
    lines.push(`    "refs": [${e.refs.map(arr).join(', ')}]`);
    lines.push('  }' + (si < slugs.length - 1 ? ',' : ''));
  });
  lines.push('}');
  return lines.join('\n') + '\n';
}

// ---- main ----
const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json') && f !== 'site.json').map((f) => f.replace(/\.json$/, ''));
const expected = JSON.parse(fs.readFileSync(EXPECT_PATH, 'utf8'));
const changed = [], reviews = [];
const clubData = {};

for (const slug of files) {
  const club = JSON.parse(fs.readFileSync(path.join(DATA_DIR, slug + '.json'), 'utf8'));
  clubData[slug] = club;
  let report;
  try {
    const parsed = await getSourceSpells(club);
    report = analyzeClub(club, parsed);
  } catch (e) {
    report = { club: slug, status: 'review', notes: ['fout bij ophalen/lezen van de bron: ' + e.message] };
  }
  if (report.status === 'same') {
    console.log(`ok        ${slug} — geen wijziging (huidig: ${report.current || '?'})`);
  } else if (report.status === 'review') {
    reviews.push(report);
    console.log(`review    ${slug}`);
    report.notes.forEach((n) => console.log('  - ' + n));
  } else {
    changed.push(report);
    const parts = [];
    if (report.close) parts.push(`sluit ${club.stints[report.close.index][0]} af per ${report.close.end}`);
    parts.push('nieuw: ' + report.newSpells.map((s) => `${s.name} (${s.start}, ${s.interim ? 'interim' : 'vast'})`).join(', '));
    console.log(`changed   ${slug} — ${parts.join('; ')}`);
  }
}

if (changed.length && !DRY) {
  for (const report of changed) {
    const club = clubData[report.club];
    applyReport(club, report);
    const refBirths = ((expected[report.club] || {}).refs || []).map((r) => r[0]);
    expected[report.club] = expectedFor(club, refBirths);
    fs.writeFileSync(path.join(DATA_DIR, report.club + '.json'), JSON.stringify(club, null, 1) + '\n');
  }
  fs.writeFileSync(EXPECT_PATH, formatExpected(expected));
  console.log('\nBijgewerkt: ' + changed.map((c) => 'data/' + c.club + '.json').join(', ') + ', scripts/expected.json');
} else if (changed.length && DRY) {
  console.log('\n(dry-run: geen bestanden geschreven)');
}
if (reviews.length) console.log('\nHandmatige controle nodig: ' + reviews.map((r) => r.club).join(', '));
process.exit(changed.length ? (reviews.length ? 11 : 10) : (reviews.length ? 1 : 0));
