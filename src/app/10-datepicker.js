var input = $('dob');
var input2 = $('dob2'), name2 = $('name2'), compareFields = $('compareFields'), cmpToggle = $('cmpToggle');

// Own date picker (dag / maand / jaar) instead of the native <input type="date"> popup.
// Firefox/Zen's native popup wants a month/year pick before the day grid and behaves
// differently per browser; three <select>s work the same everywhere (dropdowns on desktop,
// native wheels on phones) and fit the design.
var MIN_YEAR = 1900, MAX_YEAR = now.getFullYear();
var selDay = $('selDay'), selMonth = $('selMonth'), selYear = $('selYear');
var dateSheet = $('dateSheet'), dateHint = $('dateHint'), dateOk = $('dateOk');
var datePanel = dateSheet.querySelector('.sheet-panel');
var dateTarget = input, dateTrigger = null;

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
function fillSelect(sel, items) {
  clear(sel);
  items.forEach(function (it) {
    var o = document.createElement('option');
    o.value = it[0]; o.textContent = it[1];
    sel.appendChild(o);
  });
}
fillSelect(selMonth, [['', 'Kies']].concat(MONTHS_FULL_NL.map(function (n, i) { return [pad2(i + 1), n]; })));
var yearItems = [['', 'Kies']];
for (var yy = MAX_YEAR; yy >= MIN_YEAR; yy--) yearItems.push([String(yy), String(yy)]);
fillSelect(selYear, yearItems);

function syncDays() {
  var m = selMonth.value, y = selYear.value;
  var max = m ? daysInMonth(y ? +y : 2024, +m) : 31;
  var cur = selDay.value;
  var items = [['', 'Kies']];
  for (var d = 1; d <= max; d++) items.push([pad2(d), String(d)]);
  fillSelect(selDay, items);
  selDay.value = cur && +cur <= max ? cur : '';
}
function updateOk() {
  var d = selDay.value, m = selMonth.value, y = selYear.value;
  var msg = '';
  if (d && m && y) {
    if (y + '-' + m + '-' + d > TODAY_YMD) msg = 'Die datum ligt in de toekomst — kies vandaag of een eerdere datum.';
    dateOk.disabled = !!msg;
  } else {
    dateOk.disabled = true;
  }
  dateHint.hidden = !msg;
  dateHint.textContent = msg;
}
function openDate(target) {
  dateTarget = target || input;
  dateTrigger = dateTarget === input2 ? $('dob2Field') : $('dobField');
  var v = dateTarget.value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    selYear.value = v.slice(0, 4); selMonth.value = v.slice(5, 7);
    syncDays(); selDay.value = v.slice(8, 10);
  } else {
    selYear.value = ''; selMonth.value = ''; syncDays();
  }
  updateOk();
  dateSheet.hidden = false;
  document.body.style.overflow = 'hidden';
  // Focus the dialog itself, not the day <select>: focusing a select on iOS opens the
  // native picker immediately, which turned one tap on the field into a day dropdown.
  if (datePanel) datePanel.focus();
}
function closeDate() {
  if (dateSheet.hidden) return;
  dateSheet.hidden = true;
  document.body.style.overflow = '';
  if (dateTrigger) dateTrigger.focus();
}
$('dobField').addEventListener('click', function () { openDate(input); });
$('dob2Field').addEventListener('click', function () { openDate(input2); });
selDay.addEventListener('change', updateOk);
selMonth.addEventListener('change', function () { syncDays(); updateOk(); });
selYear.addEventListener('change', function () { syncDays(); updateOk(); });
dateOk.addEventListener('click', function () {
  if (dateOk.disabled) return;
  dateTarget.value = selYear.value + '-' + selMonth.value + '-' + selDay.value;
  closeDate();
  render();
});
$('dateClose').addEventListener('click', closeDate);
$('dateBack').addEventListener('click', closeDate);
$('dateCancel').addEventListener('click', closeDate);

// comparison mode: off by default; the link below the field adds a second person
function setCompare(on) {
  compareFields.hidden = !on;
  cmpToggle.textContent = on ? 'Vergelijken met iemand · uitzetten' : 'Vergelijken met iemand';
  if (!on) { input2.value = ''; name2.value = ''; }
  render();
}
cmpToggle.addEventListener('click', function () { setCompare(compareFields.hidden); });
name2.addEventListener('input', render);
