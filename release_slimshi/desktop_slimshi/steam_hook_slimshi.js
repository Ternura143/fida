/* Desktop builds only (added by pack_slimshi.py --desktop). Passes each achievement the game awards to
   Steam, using the one call the wrapper's preload exposes. Does nothing when Steam is off (no steamBridge),
   so the same build runs as a plain download. Steam's achievement API names must equal the game's ids
   (listed in release_slimshi/steam_slimshi/achievements_slimshi.csv). */
(function () {
  if (!window.steamBridge) return;
  var wait = setInterval(function () {
    var h = window['__HANDLE__'];
    if (!h || !h.bus || !h.profile) return;
    clearInterval(wait);
    // achievements earned before Steam was attached (older saves) are reported once at start; Steam ignores repeats
    try { var got = h.profile.achievements || {};
      Object.keys(got).forEach(function (id) { if (got[id]) window.steamBridge.achievement(id); }); } catch (e) { /* old save */ }
    h.bus.on('achievement', function (a) { if (a && a.id) window.steamBridge.achievement(a.id); });
  }, 500);
})();
