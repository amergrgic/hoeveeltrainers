#!/usr/bin/env node
// Data freshness check for hoeveeltrainers.nl
// Run: node scripts/freshness.mjs   (exit 0 = ok, exit 1 = review needed)
// Simulate a date with: FRESHNESS_TODAY=2027-08-01 node scripts/freshness.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const MONTHS_NL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const MAX_AGE_DAYS = 75;        // "Bijgewerkt op" older than this => review
const INTERIM_MAX_MONTHS = 6;   // ongoing interim longer than this => probably a permanent coach now

function todayDate() {
  const env = process.env.FRESHNESS_TODAY;
  if (env && /^\d{4}-\d{2}-\d{2}$/.test(env)) {
    const [y, m, d] = env.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

function parseDutchDate(text) {
  const m = text.match(/Bijgewerkt op (\d{1,2}) ([a-z]+) (\d{4})/);
  if (!m) return null;
  const mi = MONTHS_NL.indexOf(m[2]);
  if (mi === -1) return null;
  return new Date(Date.UTC(+m[3], mi, +m[1]));
}

const today = todayDate();
const clubs = fs.readdirSync(DATA_DIR)
  .filter((f) => f.endsWith('.json') && f !== 'site.json')
  .map((f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')));

const problems = [];
const lines = [];

for (const club of clubs) {
  const issues = [];
  const updated = parseDutchDate(club.source || '');
  if (!updated) {
    issues.push('geen "Bijgewerkt op <datum>" gevonden in het bronveld (data/' + club.slug + '.json)');
  } else {
    const age = Math.floor((today - updated) / 86400000);
    if (age > MAX_AGE_DAYS) {
      issues.push(`data is ${age} dagen oud (bijgewerkt ${updated.toISOString().slice(0, 10)}) — controleer de huidige ${club.role} en werk de data bij`);
    }
    // new season (June–August) without an update since June 1 => check the squads/trainers
    const month = today.getUTCMonth();
    const june1 = new Date(Date.UTC(today.getUTCFullYear(), 5, 1));
    if (month >= 5 && month <= 7 && updated < june1) {
      issues.push('nieuw seizoen (juni–augustus) maar de data is niet sinds 1 juni bijgewerkt — controleer alle selecties');
    }
  }

  const ongoing = (club.stints || []).filter((r) => r[3] === null);
  if (ongoing.length !== 1) {
    issues.push(`verwacht precies één lopende periode (eind = null), gevonden ${ongoing.length}`);
  } else {
    const [name, , start, , interim] = ongoing[0];
    const [y, m] = start.split('-').map(Number);
    const months = (today.getUTCFullYear() - y) * 12 + (today.getUTCMonth() + 1 - m);
    if (interim && months >= INTERIM_MAX_MONTHS) {
      issues.push(`${name} staat al ${months} maanden als interim-${club.role} — is er inmiddels een vaste ${club.role}?`);
    }
  }

  if (issues.length) {
    lines.push(`NEEDS REVIEW  ${club.slug}`);
    issues.forEach((i) => lines.push('  - ' + i));
    problems.push(club.slug);
  } else {
    const age = updated ? Math.floor((today - updated) / 86400000) : '?';
    lines.push(`ok            ${club.slug} — bijgewerkt ${updated ? updated.toISOString().slice(0, 10) : '?'} (${age} dagen geleden)`);
  }
}

console.log(`Data-controle hoeveeltrainers.nl — peildatum ${today.toISOString().slice(0, 10)}`);
console.log(lines.join('\n'));

if (problems.length) {
  console.log('\nActie nodig voor: ' + problems.join(', '));
  console.log('Checklist: per club de bronnen nalopen (zie README, "Databronnen per club"),');
  console.log('data/<club>.json bijwerken en de "Bijgewerkt op"-datum in het bronveld ophogen,');
  console.log('daarna `node scripts/verify.mjs && node scripts/build.mjs` en committen.');
  process.exit(1);
}
console.log('\nAlles actueel.');
