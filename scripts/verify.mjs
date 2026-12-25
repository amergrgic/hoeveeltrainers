#!/usr/bin/env node
// Sanity checks for the single-file page. No dependencies; run: node scripts/verify.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fail = [];
const check = (cond, msg) => { if (!cond) fail.push(msg); };

// 1. inline script parses
const script = html.match(/<script>\n([\s\S]*)<\/script>/);
check(!!script, 'inline <script> block not found');
if (script) {
  try { new vm.Script(script[1]); } catch (e) { fail.push('inline JS syntax error: ' + e.message); }
}

// 2. dataset literal: 72 head-coach periods by 58 distinct men since 1921, sorted, well-formed.
//    Row shape: [name, person id, start YYYY-MM, end YYYY-MM or null (still in charge), interim]
const lit = (script ? script[1] : '').match(/var STINTS = (\[[^\n]*\]);/);
let rows = [];
if (!lit) fail.push('STINTS literal not found');
else {
  try { rows = JSON.parse(lit[1]); } catch (e) { fail.push('STINTS is not valid JSON: ' + e.message); }
}
check(rows.length === 72, `expected 72 periods, got ${rows.length}`);
const pids = new Set(rows.map(r => r[1]));
const names = new Set(rows.map(r => r[0]));
check(pids.size === 58, `expected 58 distinct person ids, got ${pids.size}`);
check(names.size === 58, `expected 58 distinct names, got ${names.size}`);
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
rows.forEach((r, i) => {
  const ok = Array.isArray(r) && r.length === 5 && typeof r[0] === 'string' &&
    /^(pe\d+|fh\d+)$/.test(r[1]) && YM.test(r[2]) &&
    (r[3] === null || (YM.test(r[3]) && r[2] <= r[3])) &&
    typeof r[4] === 'boolean';
  check(ok, `row ${i} malformed: ${JSON.stringify(r)}`);
});
for (let i = 1; i < rows.length; i++) {
  check(rows[i][2] >= rows[i - 1][2], `rows not sorted by start at index ${i} (${rows[i][0]})`);
}
check(rows[0][0] === 'Bill Julian' && rows[0][2] === '1921-05', `first row should be Bill Julian 1921-05, got ${JSON.stringify(rows[0])}`);
const interimCount = rows.filter(r => r[4] === true).length;
check(interimCount === 20, `expected 20 interim/waarnemend periods, got ${interimCount}`);
const ongoing = rows.filter(r => r[3] === null);
check(ongoing.length === 1 && ongoing[0][0] === 'Sipke Hulshoff' && ongoing[0][4] === true,
  `expected one ongoing interim period (Sipke Hulshoff), got ${JSON.stringify(ongoing)}`);

// 3. reference count mirroring the page's rule: a period counts if it overlaps any month
//    from birth to the fixed peildatum (2026-12); distinct people are grouped by person id.
const pm = s => { const [y, mo] = s.split('-').map(Number); return y * 12 + mo - 1; };
const count = (birth, today = '2026-12') => {
  const b = pm(birth), t = pm(today);
  const win = rows.filter(r => pm(r[2]) <= t && (r[3] === null || pm(r[3]) >= b));
  return {
    people: new Set(win.map(r => r[1])).size,
    spells: win.length,
    interim: win.filter(r => r[4] === true).length,
  };
};
const expect = [
  ['1921-05-01', 58, 72, 20],
  ['1950-01-01', 48, 60, 17],
  ['1970-01-01', 38, 48, 17],
  ['1990-06-15', 25, 32, 12],
  ['2000-01-01', 19, 23, 7],
  ['2020-01-01', 7, 7, 2],
];
for (const [birth, people, spells, interim] of expect) {
  const got = count(birth);
  check(got.people === people && got.spells === spells && got.interim === interim,
    `count for ${birth}: expected ${people}/${spells}/${interim}, got ${got.people}/${got.spells}/${got.interim}`);
}

// 4. key UI markers still present (catches accidental deletion during edits)
for (const marker of ['id="dob"', 'id="storyBtn"', 'id="sheet"', 'id="shareBtn"', 'function renderStoryCanvas', 'lang="nl"', 'function explainText']) {
  check(html.includes(marker), `missing marker: ${marker}`);
}

if (fail.length) {
  console.error('FAIL\n- ' + fail.join('\n- '));
  process.exit(1);
}
console.log(`ok: ${rows.length} periods / ${pids.size} head coaches (${interimCount} interim), inline JS parses, ${expect.length} reference counts match`);
