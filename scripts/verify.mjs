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

// 2. dataset literal: 61 head-coach spells by 51 distinct men, sorted, well-formed
const lit = (script ? script[1] : '').match(/var STINTS = (\[[^\n]*\]);/);
let rows = [];
if (!lit) fail.push('STINTS literal not found');
else {
  try { rows = JSON.parse(lit[1]); } catch (e) { fail.push('STINTS is not valid JSON: ' + e.message); }
}
check(rows.length === 61, `expected 61 spells, got ${rows.length}`);
const pids = new Set(rows.map(r => r[1]));
const names = new Set(rows.map(r => r[0]));
check(pids.size === 51, `expected 51 distinct person ids, got ${pids.size}`);
check(names.size === 51, `expected 51 distinct names, got ${names.size}`);
rows.forEach((r, i) => {
  const ok = Array.isArray(r) && r.length === 4 && typeof r[0] === 'string' &&
    /^pe\d+$/.test(r[1]) && /^\d{4}-(0[1-9]|1[0-2])$/.test(r[2]) &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(r[3]) && r[2] <= r[3];
  check(ok, `row ${i} malformed: ${JSON.stringify(r)}`);
});
for (let i = 1; i < rows.length; i++) {
  check(rows[i][2] >= rows[i - 1][2], `rows not sorted by start at index ${i} (${rows[i][0]})`);
}

// 3. reference count mirroring the page's rule: a spell counts if it overlaps any month
//    from birth to the fixed peildatum (2026-12); distinct people are grouped by person id.
const pm = s => { const [y, mo] = s.split('-').map(Number); return y * 12 + mo - 1; };
const count = (birth, today = '2026-12') => {
  const b = pm(birth), t = pm(today);
  const win = rows.filter(r => pm(r[2]) <= t && pm(r[3]) >= b);
  return { people: new Set(win.map(r => r[1])).size, spells: win.length };
};
const expect = [
  ['1924-07-01', 51, 61],
  ['1950-01-01', 44, 52],
  ['1970-01-01', 35, 41],
  ['1990-06-15', 24, 29],
  ['2000-01-01', 17, 20],
  ['2020-01-01', 7, 7],
];
for (const [birth, people, spells] of expect) {
  const got = count(birth);
  check(got.people === people && got.spells === spells,
    `count for ${birth}: expected ${people}/${spells}, got ${got.people}/${got.spells}`);
}

// 4. key UI markers still present (catches accidental deletion during edits)
for (const marker of ['id="dob"', 'id="storyBtn"', 'id="sheet"', 'id="shareBtn"', 'function renderStoryCanvas', 'lang="nl"']) {
  check(html.includes(marker), `missing marker: ${marker}`);
}

if (fail.length) {
  console.error('FAIL\n- ' + fail.join('\n- '));
  process.exit(1);
}
console.log(`ok: ${rows.length} spells / ${pids.size} head coaches, inline JS parses, ${expect.length} reference counts match`);
