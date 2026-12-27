var CLUB = window.CLUB;
var STINTS = CLUB.stints;
var ROLE = CLUB.role, ROLE_PL = CLUB.rolePlural, ROLE_TAG = CLUB.name + '-' + CLUB.rolePlural;

var WORDS = ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'];
var now = new Date();
var TODAY_M = now.getFullYear() * 12 + now.getMonth();
var TODAY_YMD = ymd(now);
var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

var data = rowsFromStints(STINTS);
var FIRST_M = data[0].startM;
var FIRST_YMD = (function () { var y = Math.floor(FIRST_M / 12), mm = FIRST_M % 12 + 1; return y + '-' + (mm < 10 ? '0' : '') + mm + '-01'; })();

function $(id) { return document.getElementById(id); }
function ymd(d) { function p(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}
function clear(node) { node.textContent = ''; }
function human(v) {
  var p = v.split('-');
  var d = new Date(+p[0], +p[1] - 1, +p[2]);
  return d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
}
function endLabel(s) { return endLabelM(s.endM, TODAY_M); }
function spellMonths(s) { return spellMonthsM(s.startM, s.endM, TODAY_M); }
function numWord(n) { return n <= 10 ? WORDS[n] : String(n); }
function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

var lastShare = '';
var lastView = null;
var lastTracked = '';
