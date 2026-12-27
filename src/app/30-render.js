function render() {
  var val = input.value;
  var val2 = input2.value;
  var compareOn = !compareFields.hidden;
  var mode = 'all', birthM = null, hint = '', hintKind = '';

  if (val) {
    if (val > TODAY_YMD) {
      hint = 'Die datum ligt in de toekomst — kies vandaag of een eerdere datum.';
      hintKind = 'error';
    } else if (val < FIRST_YMD) {
      mode = 'life'; birthM = parseM(val.slice(0, 7));
      hint = 'Geboren vóór de lijst begint (' + fmtM(FIRST_M) + ') — je leven omvat dus elke naam op de lijst.';
      hintKind = 'note';
    } else {
      mode = 'life'; birthM = parseM(val.slice(0, 7));
    }
  }
  var isLife = mode === 'life';
  var nameB = (name2.value || '').trim() || 'de ander';
  var isCompare = compareOn && isLife && !!val2 && val2 <= TODAY_YMD;
  var birthB = isCompare ? parseM(val2.slice(0, 7)) : null;

  // field display
  var disp = $('dobDisplay');
  if (val) { disp.textContent = human(val); disp.classList.remove('is-empty'); }
  else { disp.textContent = 'Kies je geboortedatum'; disp.classList.add('is-empty'); }
  var disp2 = $('dob2Display');
  if (val2) { disp2.textContent = human(val2); disp2.classList.remove('is-empty'); }
  else { disp2.textContent = 'Kies een geboortedatum'; disp2.classList.add('is-empty'); }

  // hint
  var hintEl = $('hint');
  hintEl.hidden = !hint;
  hintEl.textContent = hint;
  hintEl.className = 'hint ' + (hintKind === 'error' ? 'hint--error' : 'hint--note');

  var fromM = isLife ? Math.max(birthM, FIRST_M) : FIRST_M;
  var w = computeWindow(fromM);
  var peeps = w.persons, spells = w.spells;
  var returning = peeps.filter(function (p) { return p.spells.length > 1; }).length;

  var fromB = isCompare ? Math.max(birthB, FIRST_M) : null;
  var wB = isCompare ? computeWindow(fromB) : null;
  var peepsB = wB ? wB.persons : [], spellsB = wB ? wB.spells : [];
  var fromU = isCompare ? Math.min(fromM, fromB) : fromM;
  var wU = isCompare ? computeWindow(fromU) : w;
  var peepsU = wU.persons;
  var pidsA = {}, pidsB = {};
  peeps.forEach(function (p) { pidsA[p.pid] = 1; });
  peepsB.forEach(function (p) { pidsB[p.pid] = 1; });
  var sharedCount = 0, onlyA = [], onlyB = [];
  peepsU.forEach(function (p) {
    var inA = !!pidsA[p.pid], inB = !!pidsB[p.pid];
    if (inA && inB) sharedCount++;
    else if (inA) onlyA.push(p);
    else if (inB) onlyB.push(p);
  });

  // scoreboard
  $('asOf').textContent = 'peildatum ' + human(TODAY_YMD);
  $('todayLine').textContent = currentSpell
    ? 'Vandaag · ' + currentSpell.name + ' · sinds ' + fmtM(currentSpell.startM).slice(0, 3) + '\u00A0' + Math.floor(currentSpell.startM / 12)
    : '';
  $('footCount').textContent = data.length + ' periodes door ' +
    Object.keys(data.reduce(function (a, s) { a[s.pid] = 1; return a; }, {})).length + ' ' + ROLE_PL + ' ' + CLUB.sinceText + '.';

  $('singleGrid').hidden = isCompare;
  $('compareGrid').hidden = !isCompare;
  var cmpDiff = $('cmpDiff');
  cmpDiff.hidden = true;
  clear(cmpDiff);
  var facts = null;
  if (!isCompare) {
    $('scoreEyebrow').textContent = isLife ? 'In jouw leven' : 'Alle ' + ROLE_PL + ' · ' + CLUB.sinceText;
    setNum($('numPeople'), peeps.length);
    setNum($('numSpells'), spells.length);
    $('explain').textContent = explainText(spells, peeps, returning, isLife);
  } else {
    facts = compareFacts(val, val2, nameB, peeps, peepsB, spells, spellsB, onlyA, onlyB, sharedCount);
    $('scoreEyebrow').textContent = 'Jij vs ' + nameB;
    $('cmpWhoA').textContent = 'Jij · ' + val.slice(0, 4);
    $('cmpWhoB').textContent = nameB + ' · ' + val2.slice(0, 4);
    setNum($('cmpNumA'), peeps.length);
    setNum($('cmpNumB'), peepsB.length);
    $('cmpSubA').textContent = spells.length + ' periodes';
    $('cmpSubB').textContent = spellsB.length + ' periodes';
    $('explain').textContent = facts.sentence;
    if (facts.extra) {
      cmpDiff.hidden = false;
      cmpDiff.appendChild(el('b', null, 'Alleen ' + facts.olderLower + ':'));
      cmpDiff.appendChild(document.createTextNode(' ' + joinNames(facts.extraNames) + '.'));
    }
  }

  // birth fact + birth rows
  var born = [], bornPids = {};
  if (isLife) {
    born = data.filter(function (s) { return s.startM <= birthM && s.endM >= birthM; });
    born.forEach(function (s) { bornPids[s.pid] = 1; });
  }
  var bornB = [], bornBPids = {};
  if (isCompare) {
    bornB = data.filter(function (s) { return s.startM <= birthB && s.endM >= birthB; });
    bornB.forEach(function (s) { bornBPids[s.pid] = 1; });
  }
  var bf = $('bornFact');
  if (!isLife) {
    bf.hidden = true; clear(bf);
  } else if (isCompare) {
    bf.hidden = false;
    clear(bf);
    var fragA = bornSentence(born, 'jij');
    var fragB = bornSentence(bornB, nameB);
    if (fragA || fragB) {
      if (fragA) bf.appendChild(fragA);
      if (fragA && fragB) bf.appendChild(document.createTextNode(' '));
      if (fragB) bf.appendChild(fragB);
    } else {
      bf.textContent = 'Geen ' + ROLE + ' geregistreerd in ' + (birthM === birthB ? 'deze geboortemaand' : 'een van beide geboortemaanden') + '.';
    }
  } else {
    bf.hidden = false;
    clear(bf);
    if (!born.length) {
      if (birthM < FIRST_M) {
        bf.appendChild(document.createTextNode('De lijst met ' + ROLE_PL + ' begint pas bij '));
        bf.appendChild(el('b', null, data[0].name));
        bf.appendChild(document.createTextNode(' in ' + fmtM(FIRST_M) + ' — na je geboorte, dus elke naam hieronder hoort bij jouw leven.'));
      } else {
        bf.textContent = 'Voor de maand waarin je geboren bent staat geen ' + ROLE + ' geregistreerd.';
      }
    } else {
      bf.appendChild(document.createTextNode('Je werd geboren terwijl '));
      appendBornList(bf, born);
      bf.appendChild(document.createTextNode(born.length === 1 ? ' ' + ROLE + ' was.' : ' ' + (born.length === 2 ? 'beiden' : 'allemaal') + ' ' + ROLE + ' waren.'));
    }
  }

  // timeline band
  var dS = fromU, dE = TODAY_M, span = Math.max(1, dE - dS + 1);
  var band = $('band'), cmpLanes = $('cmpLanes');
  band.hidden = isCompare;
  cmpLanes.hidden = !isCompare;
  var runs = [], runsB = [];
  if (!isCompare) {
    clear(band);
    band.setAttribute('aria-label', spells.length + ' periodes als ' + ROLE + ' op de tijdlijn');
    var lane = document.createElement('div');
    lane.className = 'lane';
    band.appendChild(lane);
    runs = buildLane(lane, spells, dS, span, fromM);
    $('bandTitle').textContent = isLife ? 'Jouw leven in periodes' : 'Elke periode ' + CLUB.sinceText;
  } else {
    runs = buildLane($('laneA'), spells, dS, span, fromM);
    runsB = buildLane($('laneB'), spellsB, dS, span, fromB);
    $('laneLabelA').textContent = 'Jij';
    $('laneLabelB').textContent = nameB;
    $('laneA').setAttribute('aria-label', 'Tijdlijn jouw leven');
    $('laneB').setAttribute('aria-label', 'Tijdlijn ' + nameB);
    $('bandTitle').textContent = 'Jullie leven in periodes';
  }
  var olderIsB = isCompare && val2 < val;
  var axisLeft, axisRight = fmtM(TODAY_M) + ' · vandaag';
  if (isCompare) {
    axisLeft = (olderIsB ? 'geboorte ' + nameB : 'jouw geboorte') + ' · ' + fmtM(dS);
  } else {
    axisLeft = (isLife && birthM >= FIRST_M ? 'geboorte · ' : 'vanaf · ') + fmtM(dS);
  }
  $('axisStart').textContent = axisLeft;
  $('axisEnd').textContent = axisRight;
  var axis2 = $('cmpAxis2');
  if (isCompare && val !== val2) {
    axis2.hidden = false;
    clear(axis2);
    if (olderIsB) {
      axis2.appendChild(document.createTextNode('Jouw geboorte: '));
      axis2.appendChild(el('b', null, fmtM(fromM)));
      axis2.appendChild(document.createTextNode(' — alles links daarvan in de balk van ' + nameB + ' heb jij niet meegemaakt.'));
    } else {
      axis2.appendChild(document.createTextNode(cap(nameB) + ' geboren: '));
      axis2.appendChild(el('b', null, fmtM(fromB)));
      axis2.appendChild(document.createTextNode(' — alles links daarvan in jouw balk maakte ' + nameB + ' niet mee.'));
    }
  } else {
    axis2.hidden = true; clear(axis2);
  }

  // list
  var listPeeps = isCompare ? peepsU : peeps;
  if (isCompare) {
    $('listTitle').textContent = val === val2
      ? 'Jullie ' + listPeeps.length + ' ' + ROLE_PL
      : (nameB === 'de ander'
          ? 'Jij ' + peeps.length + ' · ' + nameB + ' ' + peepsB.length + ' ' + ROLE_PL
          : 'Jouw ' + peeps.length + ' + ' + nameB + "'s " + peepsB.length + ' ' + ROLE_PL);
  } else {
    $('listTitle').textContent = isLife
      ? (peeps.length === 1 ? 'Jouw enige ' + ROLE : 'Jouw ' + peeps.length + ' ' + ROLE_PL)
      : 'Alle ' + peeps.length + ' ' + ROLE_PL;
  }
  var ol = $('coaches');
  clear(ol);
  var frag = document.createDocumentFragment();
  listPeeps.forEach(function (p, i) {
    var isBirthRow = bornPids[p.pid] || (isCompare && bornBPids[p.pid]);
    var li = document.createElement('li');
    li.className = 'coach' + (isBirthRow ? ' is-birth' : '');
    var idx = document.createElement('span');
    idx.className = 'idx';
    idx.textContent = ('0' + (i + 1)).slice(-2);
    var nm = document.createElement('div');
    nm.className = 'name';
    nm.textContent = p.name;
    var meta = document.createElement('div');
    meta.className = 'meta';
    p.spells.forEach(function (s) {
      var line = document.createElement('span');
      line.className = 'spell';
      line.textContent = (s.startM === s.endM ? fmtM(s.startM) : fmtM(s.startM) + DASH + endLabel(s)) + ' · ' + durText(spellMonths(s)) + (s.interim ? ' · interim' : '');
      meta.appendChild(line);
    });
    var tags = document.createElement('div');
    tags.className = 'tags';
    if (currentSpell && p.pid === currentSpell.pid) tags.appendChild(tag('nu', 'tag--now'));
    if (isCompare) {
      if (!pidsA[p.pid]) tags.appendChild(tag('alleen ' + nameB, 'tag--multi'));
      else if (!pidsB[p.pid]) tags.appendChild(tag('alleen jij', 'tag--multi'));
      if (bornPids[p.pid]) tags.appendChild(tag('bij jouw geboorte', 'tag--birth'));
      if (bornBPids[p.pid]) tags.appendChild(tag('bij geboorte van ' + nameB, 'tag--birth'));
    } else if (bornPids[p.pid]) {
      tags.appendChild(tag('bij je geboorte', 'tag--birth'));
    }
    if (p.spells.length > 1) tags.appendChild(tag(p.spells.length + ' periodes', 'tag--multi'));
    li.appendChild(idx); li.appendChild(nm); li.appendChild(tags); li.appendChild(meta);
    frag.appendChild(li);
  });
  ol.appendChild(frag);

  // announce + share text + url
  var summary, shareText;
  if (isCompare) {
    summary = peeps.length + ' ' + ROLE_TAG + ' (jij) vs ' + peepsB.length + ' ' + ROLE_TAG + ' (' + nameB + '), ' + sharedCount + ' gedeeld.';
    shareText = olderIsB
      ? cap(nameB) + ' maakte ' + peepsB.length + ' ' + ROLE_TAG + ' mee, ik ' + peeps.length + '. Hoeveel in jouw leven? — ' + CLUB.cta
      : 'Ik maakte ' + peeps.length + ' ' + ROLE_TAG + ' mee, ' + nameB + ' ' + peepsB.length + '. Hoeveel in jouw leven? — ' + CLUB.cta;
  } else {
    summary = isLife
      ? peeps.length + ' ' + ROLE_TAG + ' in ' + spells.length + ' periodes sinds ' + human(val) + '.'
      : 'Alle ' + peeps.length + ' ' + ROLE_TAG + ', ' + spells.length + ' periodes ' + CLUB.sinceText + '.';
    shareText = isLife
      ? peeps.length + ' ' + ROLE_TAG + ' (' + spells.length + ' periodes aan het roer) sinds mijn geboorte op ' + human(val) + ' — ' + CLUB.cta
      : CLUB.name + ' had ' + peeps.length + ' ' + ROLE_PL + ' in ' + spells.length + ' periodes ' + CLUB.sinceText + '. Hoeveel in jouw leven?';
  }
  $('announce').textContent = summary;
  lastShare = shareText;
  lastView = { isLife: isLife, isCompare: isCompare, val: val, val2: val2, nameB: nameB, birthM: birthM, birthB: birthB,
               peeps: peeps, spells: spells, peepsB: peepsB, spellsB: spellsB, returning: returning,
               sharedCount: sharedCount, onlyA: onlyA, onlyB: onlyB, olderIsB: olderIsB, facts: facts,
               born: born, bornB: bornB, runs: runs, runsB: runsB, span: span, fromM: fromU, axisLeft: axisLeft, axisRight: axisRight };
  $('storyBtn').disabled = !isLife;
  var trackKey = isCompare ? val + '|' + val2 : (isLife ? val : '');
  if (trackKey && trackKey !== lastTracked) {
    lastTracked = trackKey;
    var calcProps = { mode: isCompare ? 'compare' : 'single' };
    if (isLife && val) {
      calcProps.cohort = cohortBand(val);
      calcProps.count = countBand(peeps.length);
      calcProps.periods = countBand(spells.length);
    }
    if (isCompare) {
      calcProps.cohort2 = cohortBand(val2);
      calcProps.count2 = countBand(peepsB.length);
      calcProps.periods2 = countBand(spellsB.length);
    }
    track(isCompare ? 'vergelijking' : 'berekening', calcProps);
  }
  try {
    var u = new URL(location.href);
    if (isLife) u.searchParams.set('born', val); else u.searchParams.delete('born');
    if (isCompare) {
      u.searchParams.set('born2', val2);
      var nmVal = (name2.value || '').trim();
      if (nmVal) u.searchParams.set('name2', nmVal); else u.searchParams.delete('name2');
    } else {
      u.searchParams.delete('born2'); u.searchParams.delete('name2');
    }
    history.replaceState(null, '', u.toString());
  } catch (e) {}
  shareLinks();
}
