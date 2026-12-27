// the head coach in charge right now = latest spell that has started and not yet ended
var currentSpell = findCurrentSpell(data, TODAY_M);

function computeWindow(fromM) {
  return windowModel(data, fromM, TODAY_M);
}

function setNum(node, target) {
  // First render (no data-v yet): jump straight to the target so the prerendered "all" number
  // never flashes; later changes animate from the previous value.
  var hasPrev = node.hasAttribute('data-v');
  var from = hasPrev ? Number(node.getAttribute('data-v')) : target;
  node.setAttribute('data-v', target);
  if (!isFinite(from) || from === target || REDUCED || !window.requestAnimationFrame) {
    node.textContent = target;
    return;
  }
  var t0 = performance.now(), dur = 420;
  function step(t) {
    var k = Math.min(1, (t - t0) / dur);
    var e = 1 - Math.pow(1 - k, 3);
    node.textContent = Math.round(from + (target - from) * e);
    if (k < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function track(name, props) {
  try {
    if (window.umami && typeof window.umami.track === 'function') {
      var data = { club: CLUB.slug };
      if (props) for (var k in props) if (Object.prototype.hasOwnProperty.call(props, k)) data[k] = props[k];
      window.umami.track(name + '-' + CLUB.slug, data);
    }
  } catch (e) {}
}

// Coarse, non-identifying bands for anonymous Umami events: 5-year birth cohort and
// 10-wide result bands. Exact dates, full birth years and names are never sent.
function cohortBand(ymd) {
  var y = parseInt(String(ymd).slice(0, 4), 10);
  if (!y) return '';
  var start = Math.floor(y / 5) * 5;
  return start + '-' + (start + 4);
}
function countBand(n) {
  if (n >= 50) return '50+';
  var start = Math.floor(n / 10) * 10;
  return start + '-' + (start + 9);
}

function ageAt(olderYMD, youngerYMD) {
  var a = olderYMD.split('-'), b = youngerYMD.split('-');
  var years = (+b[0]) - (+a[0]);
  if ((+b[1]) < (+a[1]) || ((+b[1]) === (+a[1]) && (+b[2]) < (+a[2]))) years--;
  return Math.max(0, years);
}
function joinNames(names) {
  if (names.length <= 1) return names.join('');
  return names.slice(0, -1).join(', ') + ' en ' + names[names.length - 1];
}
function bornPart(s) {
  var frag = document.createDocumentFragment();
  frag.appendChild(el('b', null, s.name));
  frag.appendChild(document.createTextNode(' '));
  frag.appendChild(el('span', 'nw', '(' + fmtM(s.startM) + DASH + endLabel(s) + (s.interim ? ', interim' : '') + ')'));
  return frag;
}
function appendBornList(node, list) {
  list.forEach(function (s, i) {
    if (i) node.appendChild(document.createTextNode(i === list.length - 1 ? ' en ' : ', '));
    node.appendChild(bornPart(s));
  });
}
function bornSentence(list, label) {
  if (!list.length) return null;
  var frag = document.createDocumentFragment();
  var poss = label === 'jij' ? 'jouw' : (label === 'de ander' ? 'de geboorte van de ander' : label + "'s");
  frag.appendChild(document.createTextNode('Bij ' + poss + ' geboorte ' + (list.length === 1 ? 'was ' : 'waren ')));
  appendBornList(frag, list);
  frag.appendChild(document.createTextNode(list.length === 1 ? ' ' + ROLE + '.' : ' ' + ROLE + 'en.'));
  return frag;
}
function compareFacts(valA, valB, nameB, peepsA, peepsB, spellsA, spellsB, onlyA, onlyB, shared) {
  var olderIsB = valB < valA;
  var extra = olderIsB ? onlyB : onlyA;
  var olderLower = olderIsB ? nameB : 'jij';
  var olderCap = olderIsB ? cap(nameB) : 'Jij';
  var youngerLower = olderIsB ? 'jij' : nameB;
  var youngerPoss = olderIsB ? 'jouw leven' : (nameB === 'de ander' ? 'het leven van de ander' : nameB + "'s leven");
  var out = { olderIsB: olderIsB, extra: extra.length, extraNames: extra.map(function (p) { return p.name; }), olderLower: olderLower };
  if (valA === valB) {
    out.sentence = 'Jullie zijn op dezelfde dag geboren — precies dezelfde ' + ROLE_PL + ' dus: ' + peepsA.length + ' ' + ROLE_PL + ', ' + spellsA.length + ' periodes.';
    return out;
  }
  if (!extra.length) {
    out.sentence = 'Jullie maakten dezelfde ' + ROLE_PL + ' mee — ' + peepsA.length + ' ' + ROLE_PL + ', ' + spellsA.length + ' periodes.';
    return out;
  }
  var age = ageAt(olderIsB ? valB : valA, olderIsB ? valA : valB);
  out.sentence = olderCap + ' maakte ' + extra.length + ' ' + (extra.length === 1 ? ROLE : ROLE_PL) + ' mee die ' + youngerLower + ' nooit zag. ' +
    'Alle ' + shared + ' ' + ROLE_PL + ' uit ' + youngerPoss + ' maakte ' + olderLower + ' ook mee — ' +
    olderLower + ' was ' + (age === 0 ? 'nog geen jaar' : age) + ' toen ' + youngerLower + ' geboren werd.';
  return out;
}
function buildLane(laneEl, laneSpells, dS, span, clampFrom) {
  var ownerByMonth = new Array(span);
  laneSpells.forEach(function (s) {
    var last = Math.min(s.endM, TODAY_M);
    for (var m = Math.max(s.startM, clampFrom); m <= last; m++) {
      var cur = ownerByMonth[m - dS];
      if (!cur || s.startM >= cur.startM) ownerByMonth[m - dS] = s;
    }
  });
  clear(laneEl);
  var runs = [], i = 0;
  while (i < span) {
    var s = ownerByMonth[i];
    if (!s) { i++; continue; }
    var j = i;
    while (j < span && ownerByMonth[j] === s) j++;
    var seg = document.createElement('span');
    seg.className = 'seg ' + (s.person.color % 2 ? 'seg--ink' : 'seg--red') + (s.spellIndex > 0 ? ' seg--return' : '');
    seg.style.left = (i / span * 100).toFixed(3) + '%';
    seg.style.width = ((j - i) / span * 100 + 0.25).toFixed(3) + '%';
    seg.title = s.name + ' · ' + fmtM(s.startM) + DASH + endLabel(s);
    laneEl.appendChild(seg);
    runs.push({ s: s, i: i, j: j });
    i = j;
  }
  return runs;
}
function tag(text, cls) {
  var t = document.createElement('span');
  t.className = 'tag ' + cls;
  t.textContent = text;
  return t;
}
function explainText(spells, peeps, returning, isLife) {
  var interimCount = spells.filter(function (s) { return s.interim; }).length;
  return spells.length + ' periodes als ' + ROLE + ', verdeeld over ' + peeps.length + (peeps.length === 1 ? ' man' : ' mannen') +
    (isLife ? ' in jouw leven. ' : ' ' + CLUB.sinceText + '. ') +
    (interimCount ? (interimCount === 1 ? 'Daarvan was er 1 interim of waarnemend. ' : 'Daarvan waren er ' + interimCount + ' interim of waarnemend. ') : '') +
    (returning === 0 ? 'Geen van hen kwam terug voor een tweede periode.'
                     : cap(numWord(returning)) + ' van hen kwam' + (returning === 1 ? '' : 'en') + ' terug voor een extra periode.');
}
