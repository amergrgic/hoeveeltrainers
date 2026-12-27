// ---- story image export (1080 × 1920 PNG, drawn on a canvas) ----
function longDate(v) {
  var p = v.split('-');
  return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
}
function ensureStoryFonts() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  var specs = ['800 310px "Barlow Condensed"', '600 56px "Barlow"', '500 38px "Barlow"', '700 42px "Barlow Condensed"'];
  return Promise.all(specs.map(function (s) { return document.fonts.load(s, 'Club 24'); })).catch(function () {});
}
function drawSpaced(x, text, px, py, spacing, align) {
  var widths = [], total = 0, i;
  for (i = 0; i < text.length; i++) { var w = x.measureText(text.charAt(i)).width; widths.push(w); total += w + (i < text.length - 1 ? spacing : 0); }
  var cx = align === 'right' ? px - total : align === 'center' ? px - total / 2 : px;
  var prev = x.textAlign;
  x.textAlign = 'left';
  for (i = 0; i < text.length; i++) { x.fillText(text.charAt(i), cx, py); cx += widths[i] + spacing; }
  x.textAlign = prev;
}
function wrapLines(x, text, maxW) {
  var words = text.split(' '), lines = [], line = '';
  for (var i = 0; i < words.length; i++) {
    var next = line ? line + ' ' + words[i] : words[i];
    if (line && x.measureText(next).width > maxW) { lines.push(line); line = words[i]; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
function rrect(x, px, py, w, h, r) {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}
function drawFlag(x, fx, fy, fw, fh) {
  var f = CLUB.theme.flag;
  x.fillStyle = '#FFFFFF'; x.fillRect(fx, fy, fw, fh);
  x.fillStyle = CLUB.theme.accent;
  if (f === 'halved') { x.fillRect(fx, fy, fw / 2, fh); }
  else if (f === 'ajax') { x.fillRect(fx + fw * 0.25, fy, fw * 0.5, fh); }
  else if (f === 'psv') { for (var i = 0; i < 5; i += 2) x.fillRect(fx + fw * i / 5, fy, fw / 5, fh); }
  else if (f === 'oranje') {
    x.fillStyle = '#E8710A'; x.fillRect(fx, fy, fw, fh * 0.58);
    x.fillStyle = '#FFFFFF'; x.fillRect(fx, fy + fh * 0.58, fw, fh * 0.21);
    x.fillStyle = '#21468B'; x.fillRect(fx, fy + fh * 0.79, fw, fh * 0.21);
  }
}
function renderStoryCanvas(v) {
  var c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  var x = c.getContext('2d');
  var PAPER = '#F3EFE4', WHITE = '#FCF9F2', INK = '#16130F', RED = CLUB.theme.accent, REDB = CLUB.theme.accentBright, MUTED = '#6B6154';
  var COND = '"Barlow Condensed","Arial Narrow","Helvetica Neue",sans-serif';
  var BODY = '"Barlow",system-ui,-apple-system,"Segoe UI",sans-serif';
  var MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
  var L = 90, R = 990, W = 900;
  function sp(t) { return t.replace(/\u00A0/g, ' '); }

  x.fillStyle = PAPER; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = RED; x.fillRect(0, 0, 1080, 22);

  // masthead: club flag + wordmark
  drawFlag(x, L, 150, 130, 86);
  x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(L, 150, 130, 86);
  x.fillStyle = INK; x.font = '700 36px ' + MONO;
  drawSpaced(x, CLUB.masthead.toUpperCase(), L + 162, 192, 5, 'left');
  x.fillStyle = MUTED; x.font = '400 28px ' + MONO;
  drawSpaced(x, (CLUB.unit1 + ' · ' + CLUB.range).toUpperCase(), L + 162, 240, 4, 'left');
  x.fillStyle = INK; x.fillRect(L, 290, W, 4);

  // dark scoreboard card
  var cy = 322, ch = 740;
  x.fillStyle = INK; rrect(x, L, cy, W, ch, 16); x.fill();
  x.fillStyle = 'rgba(243,239,228,.62)'; x.font = '400 26px ' + MONO;
  drawSpaced(x, 'IN JOUW LEVEN', L + 60, cy + 62, 4, 'left');
  drawSpaced(x, 'SINDS ' + longDate(v.val).toUpperCase(), R - 60, cy + 62, 4, 'right');
  x.fillStyle = WHITE; x.font = '800 310px ' + COND; x.textAlign = 'left';
  var nPeople = String(v.peeps.length), nSpells = String(v.spells.length);
  x.fillText(nPeople, L + 55, cy + 360);
  var wPeople = x.measureText(nPeople).width;
  x.fillStyle = REDB; x.fillText(nSpells, 600, cy + 360);
  var wSpells = x.measureText(nSpells).width;
  x.fillStyle = 'rgba(243,239,228,.24)'; x.fillRect(539, cy + 106, 2, 346);
  x.fillStyle = 'rgba(243,239,228,.82)'; x.font = '400 30px ' + MONO;
  drawSpaced(x, CLUB.unit1.toUpperCase(), L + 55 + wPeople / 2, cy + 438, 5, 'center');
  drawSpaced(x, CLUB.unit2.toUpperCase(), 600 + wSpells / 2, cy + 438, 5, 'center');
  x.fillStyle = 'rgba(243,239,228,.2)'; x.fillRect(L + 60, cy + 484, W - 120, 2);
  x.fillStyle = '#EDE7D8'; x.font = '500 38px ' + BODY; x.textAlign = 'left';
  var say = explainText(v.spells, v.peeps, v.returning, true);
  wrapLines(x, say, 780).slice(0, 4).forEach(function (line, i) { x.fillText(line, L + 60, cy + 546 + i * 52); });

  // born under
  var bornNames, bornSub = '';
  if (v.born.length) {
    bornNames = 'Geboren onder ' + v.born.map(function (s) { return s.name + (s.interim ? ' (interim)' : ''); }).join(' en ');
    bornSub = '(' + v.born.map(function (s) { return sp(fmtM(s.startM)) + ' – ' + sp(endLabel(s)); }).join(' / ') + ')';
  } else if (v.birthM < FIRST_M) {
    bornNames = 'Geboren vóór de eerste ' + ROLE + ' op de lijst';
    bornSub = '(de lijst begint in ' + sp(fmtM(FIRST_M)) + ')';
  } else {
    bornNames = 'Geen ' + ROLE + ' geregistreerd in je geboortemaand';
  }
  var sizes = [56, 50, 44, 40, 36, 32], fs = 32;
  for (var k = 0; k < sizes.length; k++) {
    x.font = '600 ' + sizes[k] + 'px ' + BODY;
    if (x.measureText(bornNames).width <= W) { fs = sizes[k]; break; }
  }
  x.font = '600 ' + fs + 'px ' + BODY; x.fillStyle = INK; x.textAlign = 'left';
  x.fillText(bornNames, L, 1148);
  if (bornSub) { x.font = '400 28px ' + MONO; x.fillStyle = MUTED; x.fillText(bornSub, L, 1198); }

  // month-by-month timeline
  var ty = 1256, th = 34;
  x.fillStyle = 'rgba(22,19,15,.07)'; x.fillRect(L, ty, W, th);
  // one block per calendar year: who was in charge at year's end; solid blocks alternate red/black by block
  var owner = new Array(v.span);
  v.runs.forEach(function (r) { for (var q = r.i; q < r.j; q++) owner[q] = r.s; });
  var years = [], cur = null;
  for (var mm = 0; mm < v.span; mm++) {
    var yy = Math.floor((v.fromM + mm) / 12);
    if (!cur || cur.y !== yy) { if (cur) years.push(cur); cur = { y: yy, a: mm, b: mm + 1, last: null }; }
    else cur.b = mm + 1;
    if (owner[mm]) cur.last = owner[mm];
  }
  if (cur) years.push(cur);
  var strip = [];
  years.forEach(function (yr) {
    var s = yr.last, last = strip[strip.length - 1];
    if (last && s && last.s === s) { last.b = yr.b; return; }
    strip.push({ s: s, a: yr.a, b: yr.b });
  });
  var ci = 0;
  strip.forEach(function (r) {
    if (!r.s) { ci++; return; }
    var rx = L + (r.a / v.span) * W, rw = Math.max(8, ((r.b - r.a) / v.span) * W + 0.6);
    x.save();
    x.globalAlpha = r.s.spellIndex > 0 ? 0.55 : 1;
    x.fillStyle = ci % 2 ? INK : RED;
    ci++;
    x.fillRect(rx, ty, rw, th);
    x.restore();
  });
  x.fillStyle = MUTED; x.font = '400 28px ' + MONO;
  x.textAlign = 'left'; x.fillText(v.axisLeft, L, 1336);
  x.textAlign = 'right'; x.fillText(v.axisRight, R, 1336);

  // call to action
  var by = 1424, bh = 152;
  x.fillStyle = WHITE; x.fillRect(L, by, W, bh);
  x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(L + 2, by + 2, W - 4, bh - 4);
  x.fillStyle = RED; x.font = '700 30px ' + MONO;
  drawSpaced(x, 'HOEVEEL HEB JIJ MEEGEMAAKT?', 540, by + 60, 3, 'center');
  x.fillStyle = INK; x.font = '700 42px ' + MONO;
  drawSpaced(x, CLUB.cta, 540, by + 118, 2, 'center');

  // credit + bottom bar
  x.fillStyle = '#5B5346'; x.font = '500 24px ' + BODY; x.textAlign = 'center';
  x.fillText('amergrgic.com · peildatum ' + sp(fmtM(TODAY_M)), 540, 1614);
  x.fillText(CLUB.storySource, 540, 1650);
  x.fillStyle = RED; x.fillRect(0, 1898, 1080, 22);
  return c;
}

function renderCompareCanvas(v) {
  var c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  var x = c.getContext('2d');
  var PAPER = '#F3EFE4', WHITE = '#FCF9F2', INK = '#16130F', RED = CLUB.theme.accent, REDB = CLUB.theme.accentBright, MUTED = '#6B6154';
  var COND = '"Barlow Condensed","Arial Narrow","Helvetica Neue",sans-serif';
  var BODY = '"Barlow",system-ui,-apple-system,"Segoe UI",sans-serif';
  var MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
  var L = 90, R = 990, W = 900;
  function sp(t) { return t.replace(/\u00A0/g, ' '); }
  function fit(text, startPx, maxW, weight) {
    var sizes = [startPx, startPx - 4, startPx - 8, startPx - 12, 30, 26], fs = sizes[sizes.length - 1];
    for (var i = 0; i < sizes.length; i++) {
      x.font = weight + ' ' + sizes[i] + 'px ' + BODY;
      if (x.measureText(text).width <= maxW) { fs = sizes[i]; break; }
    }
    x.font = weight + ' ' + fs + 'px ' + BODY;
    return fs;
  }
  x.fillStyle = PAPER; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = RED; x.fillRect(0, 0, 1080, 22);
  drawFlag(x, L, 150, 130, 86);
  x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(L, 150, 130, 86);
  x.fillStyle = INK; x.font = '700 36px ' + MONO;
  drawSpaced(x, CLUB.masthead.toUpperCase(), L + 162, 192, 5, 'left');
  x.fillStyle = MUTED; x.font = '400 28px ' + MONO;
  drawSpaced(x, (CLUB.unit1 + ' · ' + CLUB.range).toUpperCase(), L + 162, 240, 4, 'left');
  x.fillStyle = INK; x.fillRect(L, 290, W, 4);

  // dark comparison card
  var cy = 322, ch = 740;
  x.fillStyle = INK; rrect(x, L, cy, W, ch, 16); x.fill();
  x.fillStyle = 'rgba(243,239,228,.62)'; x.font = '400 26px ' + MONO;
  drawSpaced(x, ('JIJ VS ' + v.nameB).toUpperCase(), L + 60, cy + 62, 4, 'left');
  drawSpaced(x, 'SINDS ' + longDate(v.olderIsB ? v.val2 : v.val).toUpperCase(), R - 60, cy + 62, 4, 'right');
  x.fillStyle = 'rgba(243,239,228,.82)'; x.font = '400 26px ' + MONO;
  drawSpaced(x, ('JIJ · ' + v.val.slice(0, 4)).toUpperCase(), L + 60, cy + 126, 3, 'left');
  drawSpaced(x, (v.nameB + ' · ' + v.val2.slice(0, 4)).toUpperCase(), 596, cy + 126, 3, 'left');
  x.fillStyle = WHITE; x.font = '800 250px ' + COND; x.textAlign = 'left';
  var nA = String(v.peeps.length), nB = String(v.peepsB.length);
  x.fillText(nA, L + 55, cy + 356);
  var wA = x.measureText(nA).width;
  x.fillStyle = REDB; x.fillText(nB, 596, cy + 356);
  var wB = x.measureText(nB).width;
  x.fillStyle = 'rgba(243,239,228,.24)'; x.fillRect(539, cy + 160, 2, 250);
  x.fillStyle = 'rgba(243,239,228,.82)'; x.font = '400 26px ' + MONO;
  drawSpaced(x, CLUB.unit1.toUpperCase(), L + 55 + wA / 2, cy + 408, 4, 'center');
  drawSpaced(x, CLUB.unit1.toUpperCase(), 596 + wB / 2, cy + 408, 4, 'center');
  x.font = '400 24px ' + MONO; x.fillStyle = 'rgba(243,239,228,.6)'; x.textAlign = 'left';
  x.fillText(v.spells.length + ' periodes', L + 60, cy + 452);
  x.fillText(v.spellsB.length + ' periodes', 600, cy + 452);
  x.fillStyle = 'rgba(243,239,228,.2)'; x.fillRect(L + 60, cy + 488, W - 120, 2);
  x.fillStyle = '#EDE7D8'; x.font = '500 38px ' + BODY; x.textAlign = 'left';
  wrapLines(x, v.facts ? v.facts.sentence : '', 780).slice(0, 4).forEach(function (line, i) { x.fillText(line, L + 60, cy + 548 + i * 50); });

  // birth lines
  var bornA = v.born.length ? v.born.map(function (s) { return s.name; }).join(' en ') : '—';
  var bornB = v.bornB.length ? v.bornB.map(function (s) { return s.name; }).join(' en ') : '—';
  var possB = v.nameB === 'de ander' ? 'de geboorte van de ander' : v.nameB + "'s";
  x.fillStyle = INK; x.textAlign = 'left';
  fit('Bij jouw geboorte: ' + bornA, 48, W, '600'); x.fillText('Bij jouw geboorte: ' + bornA, L, 1130);
  fit('Bij ' + possB + ' geboorte: ' + bornB, 48, W, '600'); x.fillText('Bij ' + possB + ' geboorte: ' + bornB, L, 1188);

  // two timeline lanes (year blocks, simplified like the single story)
  var ty = 1244, th = 28, bx = L + 78, bw = W - 78;
  function drawStrip(runs, y) {
    x.fillStyle = 'rgba(22,19,15,.07)'; x.fillRect(bx, y, bw, th);
    var owner = new Array(v.span);
    runs.forEach(function (r) { for (var q = r.i; q < r.j; q++) owner[q] = r.s; });
    var years = [], cur = null;
    for (var mm = 0; mm < v.span; mm++) {
      var yy = Math.floor((v.fromM + mm) / 12);
      if (!cur || cur.y !== yy) { if (cur) years.push(cur); cur = { y: yy, a: mm, b: mm + 1, last: null }; }
      else cur.b = mm + 1;
      if (owner[mm]) cur.last = owner[mm];
    }
    if (cur) years.push(cur);
    var strip = [];
    years.forEach(function (yr) {
      var s = yr.last, last = strip[strip.length - 1];
      if (last && s && last.s === s) { last.b = yr.b; return; }
      strip.push({ s: s, a: yr.a, b: yr.b });
    });
    var ci = 0;
    strip.forEach(function (r) {
      if (!r.s) { ci++; return; }
      var rx = bx + (r.a / v.span) * bw, rw = Math.max(8, ((r.b - r.a) / v.span) * bw + 0.6);
      x.save(); x.globalAlpha = r.s.spellIndex > 0 ? 0.55 : 1;
      x.fillStyle = ci % 2 ? INK : RED; ci++;
      x.fillRect(rx, y, rw, th); x.restore();
    });
  }
  x.fillStyle = MUTED; x.font = '400 24px ' + MONO; x.textAlign = 'left';
  x.fillText('JIJ', L, ty + 21);
  drawStrip(v.runs, ty);
  x.fillStyle = MUTED; x.font = '400 24px ' + MONO;
  x.fillText(sp(cap(v.nameB)).toUpperCase().slice(0, 8), L, ty + th + 12 + 21);
  drawStrip(v.runsB, ty + th + 12);
  x.fillStyle = MUTED; x.font = '400 26px ' + MONO;
  x.textAlign = 'left'; x.fillText(v.axisLeft, L, ty + 2 * th + 56);
  x.textAlign = 'right'; x.fillText(v.axisRight, R, ty + 2 * th + 56);

  // call to action
  var by = 1424, bh = 152;
  x.fillStyle = WHITE; x.fillRect(L, by, W, bh);
  x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(L + 2, by + 2, W - 4, bh - 4);
  x.fillStyle = RED; x.font = '700 30px ' + MONO;
  drawSpaced(x, 'HOEVEEL HEB JIJ MEEGEMAAKT?', 540, by + 60, 3, 'center');
  x.fillStyle = INK; x.font = '700 42px ' + MONO;
  drawSpaced(x, CLUB.cta, 540, by + 118, 2, 'center');

  x.fillStyle = '#5B5346'; x.font = '500 24px ' + BODY; x.textAlign = 'center';
  x.fillText('amergrgic.com · peildatum ' + sp(fmtM(TODAY_M)), 540, 1614);
  x.fillText(CLUB.storySource, 540, 1650);
  x.fillStyle = RED; x.fillRect(0, 1898, 1080, 22);
  return c;
}

var storyURL = null, storyFile = null;
function closeSheet() { $('sheet').hidden = true; document.body.style.overflow = ''; }
function openSheet() { $('sheet').hidden = false; document.body.style.overflow = 'hidden'; $('sheetClose').focus(); }
$('storyBtn').addEventListener('click', function () {
  if (!lastView || !lastView.isLife) return;
  ensureStoryFonts().then(function () {
    var canvas = lastView.isCompare ? renderCompareCanvas(lastView) : renderStoryCanvas(lastView);
    canvas.toBlob(function (blob) {
      if (!blob) { toast('Afbeelding maken mislukt'); return; }
      if (storyURL) URL.revokeObjectURL(storyURL);
      storyURL = URL.createObjectURL(blob);
      var name = CLUB.slug + '-' + ROLE_PL + '-' + lastView.val + (lastView.isCompare ? '-vs-' + lastView.val2 : '') + '.png';
      try { storyFile = new File([blob], name, { type: 'image/png' }); } catch (e) { storyFile = null; }
      $('sheetImg').src = storyURL;
      $('sheetSave').href = storyURL;
      $('sheetSave').download = name;
      track('verhaal');
      openSheet();
    }, 'image/png');
  });
});
$('sheetShare').addEventListener('click', function () {
  track('verhaal-delen');
  var file = storyFile;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: document.title, text: lastShare }).catch(function () {});
  } else {
    $('sheetSave').click();
    toast('Afbeelding opgeslagen');
  }
});
$('sheetClose').addEventListener('click', closeSheet);
$('sheetBack').addEventListener('click', closeSheet);
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!$('shareSheet').hidden) closeShare();
  else if (!$('sheet').hidden) closeSheet();
  else if (!dateSheet.hidden) closeDate();
});
