/* Registers the offline cache on a real host only: not inside a portal's or itch.io's iframe (they run their
   own CDN), not over plain http other than localhost, and never when the page is opened with ?nosw. */
(function () {
  var local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!('serviceWorker' in navigator) || window.top !== window || /[?&]nosw\b/.test(location.search)) return;
  if (location.protocol !== 'https:' && !local) return;
  window.addEventListener('load', function () { navigator.serviceWorker.register('./sw_slimshi.js').catch(function () {}); });
})();
