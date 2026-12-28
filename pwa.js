/* XIFAN PWA: service worker + install prompt (Android/desktop) + iOS instructions. */
(function () {
  'use strict';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
  }
  const btn = document.getElementById('installBtn');
  const help = document.getElementById('installHelp');
  if (!btn) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) { btn.classList.add('hidden'); return; }
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.classList.remove('hidden'); });
  window.addEventListener('appinstalled', () => { deferred = null; btn.classList.add('hidden'); if (help) help.classList.add('hidden'); });
  if (isIOS) btn.classList.remove('hidden'); // iOS has no beforeinstallprompt
  btn.addEventListener('click', async () => {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (_) {} deferred = null; btn.classList.add('hidden'); return; }
    if (help) {
      help.innerHTML = isIOS
        ? '<b>Install on iPhone/iPad:</b> tap <b>Share ⬆</b> in Safari → <b>Add to Home Screen</b> → <b>Add</b>. Then open XIFAN from its icon (landscape best).'
        : '<b>Install:</b> browser menu <b>⋮ / …</b> → <b>Install app</b> (Chrome/Edge on Android, Windows &amp; Mac). On Mac Safari: <b>File → Add to Dock</b>.';
      help.classList.toggle('hidden');
    }
  });
})();
