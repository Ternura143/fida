/* Optional Steamworks hookup (achievements, overlay) through steamworks.js. A stub until the game has an
   AppID: it does nothing unless BOTH the steamworks.js package is installed next to this file and a
   steam_appid_slimshi.txt with the AppID sits beside it (or STEAM_APPID is set). The game itself needs no
   change to run without it.

   To turn it on (after Steam gives you an AppID):
     1. npm install steamworks.js  (in the staged app folder; it bundles the Steamworks redistributables)
     2. put the AppID in steam_appid_slimshi.txt (only for testing outside Steam; Steam sets it when it launches the game)
     3. nothing to change in the game: pack_slimshi.py --desktop adds steam_hook_slimshi.js, which forwards
        every 'achievement' event the game already emits to window.steamBridge.achievement(id). Create the
        same ids in Steamworks (release_slimshi/steam_slimshi/achievements_slimshi.csv).
   Not tested: it needs a Steam client and a real AppID. */
const fs = require('node:fs');
const path = require('node:path');

let sw = null, client = null;
function appId() {
  if (process.env.STEAM_APPID) return Number(process.env.STEAM_APPID);
  const f = path.join(__dirname, 'steam_appid_slimshi.txt');
  return fs.existsSync(f) ? Number(fs.readFileSync(f, 'utf8').trim()) : 0;
}
function load() {
  if (sw !== null) return sw;
  try { sw = appId() ? require('steamworks.js') : false; } catch (_) { sw = false; }
  return sw;
}

module.exports = {
  active: () => !!load(),
  // the overlay needs these switches before the app is ready
  beforeReady(app) { if (load()) { try { sw.electronEnableSteamOverlay(); } catch (_) { /* no overlay */ } } },
  init() {
    if (!load()) return;
    try { client = sw.init(appId()); } catch (e) { client = null; console.warn('Steam not available:', e.message); return; }
    const { ipcMain } = require('electron');
    ipcMain.on('steam-achievement', (_e, id) => { try { if (typeof id === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(id)) client.achievement.activate(id); } catch (_) { /* offline */ } });
  }
};
