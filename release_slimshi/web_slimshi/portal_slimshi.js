/* Web-portal hooks, added only by pack_slimshi.py --portal crazygames|poki (off in every other build).
   Loaded as a plain script before the game. It needs nothing from the game's code: it reads the test
   handle (window.__HANDLE__) the game sets once its first place is built.
   - loading finished: when that handle appears;
   - gameplay start / stop: while game.state is 'play', the game is not paused and the tab is visible;
   - ads: window.portalAd('midgame' | 'reward') returns a promise of true/false. ADS is false, so it always
     resolves false until someone wires it to a natural break (back to the map, after a catch card) and
     turns ADS on. Audio is muted for the length of an ad by suspending the game's AudioContexts.
   Checked 2026-12-05: CrazyGames v3 script URL, SDK.init() and the loadingStart/loadingStop rename on
   docs.crazygames.com; Poki script URL, init, gameLoadingFinished, gameplayStart/Stop, commercialBreak and
   rewardedBreak (resolves true when the reward is earned) on developers.poki.com. Not re-checked: the exact
   requestAd callback names on CrazyGames and the start-callback argument of the Poki breaks. Test both in
   each portal's QA tool before submitting. */
(function () {
  var PORTAL = '__PORTAL__';
  var ADS = false;
  var HANDLE = '__HANDLE__';

  // remember every AudioContext the game creates, so an ad can silence it
  var contexts = [];
  var AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    var Wrapped = class extends AC { constructor(o) { super(o); contexts.push(this); } };
    window.AudioContext = Wrapped;
    if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
  }
  function mute(on) { contexts.forEach(function (c) { try { if (on) c.suspend(); else c.resume(); } catch (e) { /* closed */ } }); }

  var sdk = null;
  async function init() {
    try {
      if (PORTAL === 'crazygames' && window.CrazyGames) {
        var CG = window.CrazyGames.SDK;
        await CG.init();
        if (CG.environment === 'disabled') return;
        sdk = {
          loading: function () { CG.game.loadingStart(); },
          loaded: function () { CG.game.loadingStop(); },
          start: function () { CG.game.gameplayStart(); },
          stop: function () { CG.game.gameplayStop(); },
          ad: function (kind) {
            return new Promise(function (done) {
              CG.ad.requestAd(kind === 'reward' ? 'rewarded' : 'midgame', {
                adStarted: function () { mute(true); },
                adFinished: function () { mute(false); done(true); },
                adError: function () { mute(false); done(false); }
              });
            });
          }
        };
      } else if (PORTAL === 'poki' && window.PokiSDK) {
        var P = window.PokiSDK;
        await P.init();
        sdk = {
          loading: function () {},
          loaded: function () { P.gameLoadingFinished(); },
          start: function () { P.gameplayStart(); },
          stop: function () { P.gameplayStop(); },
          ad: function (kind) {
            var run = kind === 'reward' ? P.rewardedBreak(function () { mute(true); }) : P.commercialBreak(function () { mute(true); });
            return run.then(function (ok) { mute(false); return ok !== false; }, function () { mute(false); return false; });
          }
        };
      }
    } catch (e) { sdk = null; }
    if (!sdk) return;
    try { sdk.loading(); } catch (e) { /* optional */ }
    var playing = false;
    var wait = setInterval(function () {
      var h = window[HANDLE];
      if (!h || !h.game) return;
      clearInterval(wait);
      try { sdk.loaded(); } catch (e) { /* ignore */ }
      setInterval(function () {
        var now = h.game.state === 'play' && !h.game.paused && !document.hidden;
        if (now === playing) return;
        playing = now;
        try { if (now) sdk.start(); else sdk.stop(); } catch (e) { /* ignore */ }
      }, 500);
    }, 250);
  }
  window.portalAd = function (kind) { return sdk && ADS ? sdk.ad(kind) : Promise.resolve(false); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
