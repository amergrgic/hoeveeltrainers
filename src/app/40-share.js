// share
var toastTimer = null;
function toast(msg) {
  var t = $('toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
}
function fallbackCopy(text) {
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    toast(ok ? 'Link gekopieerd' : 'Kopiëren mislukt');
  } catch (e) { toast('Kopiëren mislukt'); }
}
function copyUrl(url) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(function () { toast('Link gekopieerd'); }, function () { fallbackCopy(url); });
  } else {
    fallbackCopy(url);
  }
}
// Share links for the current view (URL already carries ?born / ?born2 / ?name2 via replaceState).
function shareLinks() {
  var url = location.href;
  var enc = encodeURIComponent;
  var text = lastShare;
  var tail = ' — ' + CLUB.cta;
  if (text.slice(-tail.length) === tail) text = text.slice(0, -tail.length);
  var set = function (id, href) { var a = $(id); if (a) a.href = href; };
  set('shWhatsapp', 'https://wa.me/?text=' + enc(text + ' ' + url));
  set('shX', 'https://x.com/intent/post?text=' + enc(text) + '&url=' + enc(url));
  set('shFacebook', 'https://www.facebook.com/sharer/sharer.php?u=' + enc(url));
  set('shLinkedin', 'https://www.linkedin.com/sharing/share-offsite/?url=' + enc(url));
  set('shReddit', 'https://www.reddit.com/submit?url=' + enc(url) + '&title=' + enc(text));
  set('shTelegram', 'https://t.me/share/url?url=' + enc(url) + '&text=' + enc(text));
  set('shEmail', 'mailto:?subject=' + enc('Hoeveel ' + CLUB.name + '-' + CLUB.rolePlural + ' heb jij meegemaakt?') + '&body=' + enc(text + '\n\n' + url));
  $('sharePreview').textContent = text;
}
function openShare() {
  shareLinks();
  $('shareSheet').hidden = false;
  document.body.style.overflow = 'hidden';
  $('shareClose').focus();
}
function closeShare() {
  if ($('shareSheet').hidden) return;
  $('shareSheet').hidden = true;
  document.body.style.overflow = '';
  $('shareBtn').focus();
}
$('shareBtn').addEventListener('click', function () { track('delen'); openShare(); });
$('shareClose').addEventListener('click', closeShare);
$('shareBack').addEventListener('click', closeShare);
$('shareCopy').addEventListener('click', function () { track('delen-kopie'); copyUrl(location.href); });
if (navigator.share) {
  $('shareNative').hidden = false;
  $('shareNative').addEventListener('click', function () {
    track('delen-meer');
    navigator.share({ title: document.title, text: lastShare, url: location.href }).catch(function () {});
  });
}
['shWhatsapp', 'shX', 'shFacebook', 'shLinkedin', 'shReddit', 'shTelegram', 'shEmail'].forEach(function (id) {
  $(id).addEventListener('click', function () {
    track('delen-' + $(id).getAttribute('data-net'));
    closeShare();
  });
});
