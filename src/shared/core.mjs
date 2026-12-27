export const DASH = '\u00A0\u2013\u00A0';
export const MONTHS_SHORT_NL = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const MONTHS_FULL_NL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

export function parseM(s) {
  var p = s.split('-');
  return (+p[0]) * 12 + (+p[1]) - 1;
}

export function ym(y, m) {
  return String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0');
}

export function peildatumM(now) {
  var d = now || new Date();
  return d.getFullYear() * 12 + d.getMonth();
}

export function fmtM(x, months, nbsp) {
  var m = months || MONTHS_SHORT_NL;
  var nb = nbsp == null ? '\u00A0' : nbsp;
  return m[x % 12] + nb + Math.floor(x / 12);
}

export function durText(n, yearUnit, monthUnit) {
  var yu = yearUnit == null ? 'j' : yearUnit;
  var mu = monthUnit == null ? 'm' : monthUnit;
  if (n >= 12) {
    var y = Math.floor(n / 12), m = n % 12;
    return y + yu + (m ? ' ' + m + mu : '');
  }
  return n + mu;
}

export function endLabelM(endM, todayM) {
  return endM > todayM ? 'nu' : fmtM(endM);
}

export function spellMonthsM(startM, endM, todayM) {
  return Math.min(endM, todayM) - startM + 1;
}

export function rowsFromStints(stints) {
  var rows = stints.map(function (r) {
    return { name: r[0], pid: r[1], startM: parseM(r[2]), endM: r[3] ? parseM(r[3]) : Infinity, interim: !!r[4] };
  });
  rows.sort(function (a, b) { return a.startM - b.startM || (a.endM === b.endM ? 0 : a.endM - b.endM); });
  return rows;
}

export function windowModel(rows, fromM, todayM) {
  var spells = rows.filter(function (s) { return s.startM <= todayM && s.endM >= fromM; });
  var persons = [], byPid = {};
  spells.forEach(function (s) {
    if (!byPid[s.pid]) {
      byPid[s.pid] = { name: s.name, pid: s.pid, spells: [], color: persons.length };
      persons.push(byPid[s.pid]);
    }
    s.person = byPid[s.pid];
    s.spellIndex = byPid[s.pid].spells.length;
    byPid[s.pid].spells.push(s);
  });
  return { spells: spells, persons: persons, fromM: fromM };
}

export function findCurrentSpell(rows, todayM) {
  return rows.filter(function (s) { return s.startM <= todayM && s.endM >= todayM; })
    .sort(function (a, b) { return a.startM - b.startM; }).pop();
}

export function fullModel(stints, todayM) {
  var rows = rowsFromStints(stints);
  var fromM = rows.length ? rows[0].startM : todayM;
  var win = windowModel(rows, fromM, todayM);
  var persons = win.persons;
  var current = findCurrentSpell(rows, todayM);
  return {
    rows: rows,
    spells: win.spells,
    persons: persons,
    current: current,
    interim: rows.filter(function (s) { return s.interim; }).length,
    returning: persons.filter(function (p) { return p.spells.length > 1; }).length
  };
}

export function countsOf(stints) {
  var seen = {};
  var people = 0;
  var interim = 0;
  for (var i = 0; i < stints.length; i++) {
    var pid = stints[i][1];
    if (!Object.prototype.hasOwnProperty.call(seen, pid)) { seen[pid] = 1; people++; }
    if (stints[i][4]) interim++;
  }
  return { people: people, spells: stints.length, interim: interim };
}
