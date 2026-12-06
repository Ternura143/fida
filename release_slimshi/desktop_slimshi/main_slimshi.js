/* Desktop wrapper (Electron main process) for the packed public build.

   The game is served from inside the app through a private scheme, app://game/, because ES modules,
   GLB models and WebGL textures are refused from file://. Nothing is fetched from the network: every
   request that is not app:, data:, blob: or a file inside the game folder is cancelled, new windows are refused and navigation away
   from app://game/ is blocked. The page gets no Node.js (contextIsolation on, nodeIntegration off,
   sandboxed renderer). F11 or Alt+Enter toggles fullscreen.
   Saves live in the browser storage of app://game, inside Electron's userData folder
   (Windows: %APPDATA%\<productName>, Linux: ~/.config/<productName>), which is what Steam Cloud syncs. */
const { app, BrowserWindow, Menu, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const steam = require('./steam_slimshi.js');

const ROOT = path.join(__dirname, 'game_slimshi');
const PRODUCT = require('./package.json').productName;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);
steam.beforeReady(app);
if (!app.requestSingleInstanceLock()) app.quit();

function serve(req) {
  const url = new URL(req.url);
  if (url.host !== 'game') return new Response('not found', { status: 404 });
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT + path.sep)) return new Response('forbidden', { status: 403 });
  return net.fetch(pathToFileURL(full).toString());
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540, backgroundColor: '#0d2226', title: PRODUCT,
    autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, 'icon_slimshi.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false,
      preload: steam.active() ? path.join(__dirname, 'preload_slimshi.js') : undefined }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // player mode always: the desktop build has no address bar, so ?dev=0 makes the developer save unreachable
  win.loadURL('app://game/index.html?dev=0');
  return win;
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', serve);
  const ses = session.defaultSession;
  // no spell-check dictionaries: Chromium would fetch them from Google's servers
  ses.setSpellCheckerEnabled(false);
  ses.setSpellCheckerLanguages([]);
  ses.setSpellCheckerDictionaryDownloadURL('app://game/no-dictionaries/');
  // the app: handler reads the game through file: URLs, so those pass too, but only inside the game folder
  const inside = pathToFileURL(ROOT).toString() + '/';
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(/^(app|data|blob|devtools):/.test(d.url) || d.url.startsWith(inside)) }));
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'fullscreen' || perm === 'pointerLock'));
  steam.init();
  createWindow();
});
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.on('window-all-closed', () => app.quit());
process.on('SIGTERM', () => app.quit());
