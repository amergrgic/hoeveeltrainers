// init
try {
  var params = new URLSearchParams(location.search);
  var q = params.get('born');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) input.value = q;
  var q2 = params.get('born2');
  var n2 = params.get('name2');
  if (q2 && /^\d{4}-\d{2}-\d{2}$/.test(q2)) {
    compareFields.hidden = false;
    cmpToggle.textContent = 'Vergelijken met iemand · uitzetten';
    input2.value = q2;
    if (n2) name2.value = n2.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 24);
  }
} catch (e) {}
render();
