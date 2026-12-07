#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

function usage() {
  console.log(`Usage:
  node native_app_slimshi/desktop_tauri_slimshi/build_electron_dmg_exe_slimshi.mjs --api-base https://your-prod.vercel.app

Options:
  --api-base URL      Live Vercel/Neon API origin for /api rewriting.
  --cache DIR         Working cache root. Default: ~/Library/Caches/fida_native_slimshi
  --artifacts DIR     Output artifact directory. Default: <cache>/electron_artifacts_slimshi
`);
}

function parseArgs(argv) {
  const out = {
    apiBase: process.env.FIDA_API_BASE_SLIMSHI || '',
    cache: process.env.FIDA_NATIVE_CACHE_SLIMSHI || path.join(os.homedir(), 'Library', 'Caches', 'fida_native_slimshi'),
    artifacts: ''
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--api-base') out.apiBase = argv[++i] || '';
    else if (arg === '--cache') out.cache = argv[++i] || out.cache;
    else if (arg === '--artifacts') out.artifacts = argv[++i] || '';
    else if (arg === '--help') {
      usage();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  out.apiBase = String(out.apiBase || '').replace(/\/+$/, '');
  if (!out.apiBase) throw new Error('Missing --api-base (or FIDA_API_BASE_SLIMSHI).');
  out.artifacts = out.artifacts || path.join(out.cache, 'electron_artifacts_slimshi');
  return out;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyInto(src, dest) {
  fs.cpSync(src, dest, { recursive: true });
}

function run(cmd, args, cwd, extraEnv) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv }
  });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed with code ${result.status}`);
  }
}

function injectBridge(indexPath, apiBase) {
  const html = fs.readFileSync(indexPath, 'utf8');
  const snippet = [
    `<script>window.__FIDA_API_BASE_SLIMSHI=${JSON.stringify(apiBase)};window.__FIDA_FORCE_API_REWRITE_SLIMSHI=true;window.__FIDA_NATIVE_CHANNEL_SLIMSHI="electron";</script>`,
    '<script src="./js_slimshi/appbridge_slimshi.js"></script>'
  ].join('\n');
  if (html.includes('appbridge_slimshi.js')) return;
  const needle = '<script type="module" src="./js_slimshi/main_slimshi.js"></script>';
  const next = html.includes(needle)
    ? html.replace(needle, `${snippet}\n${needle}`)
    : html.replace('</body>', `${snippet}\n</body>`);
  fs.writeFileSync(indexPath, next, 'utf8');
}

function stageWebAssets(webDir, apiBase) {
  fs.rmSync(webDir, { recursive: true, force: true });
  ensureDir(webDir);
  for (const name of ['index.html', 'assets_slimshi', 'css_slimshi', 'fonts_slimshi', 'js_slimshi', 'vendor_slimshi', 'labs_slimshi']) {
    copyInto(path.join(root, name), path.join(webDir, path.basename(name)));
  }
  injectBridge(path.join(webDir, 'index.html'), apiBase);
}

function resolveIconSources() {
  const png = path.join(root, 'release_slimshi', 'web_slimshi', 'icons_slimshi', 'icon_512_slimshi.png');
  const ico = path.join(root, 'release_slimshi', 'web_slimshi', 'icons_slimshi', 'icon_slimshi.ico');
  if (!fs.existsSync(png)) throw new Error(`Missing icon source: ${png}`);
  return { png, ico: fs.existsSync(ico) ? ico : '' };
}

function writeWorkspaceFiles(workspaceDir) {
  const mainCjs = `const { app, BrowserWindow, Menu, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'game_slimshi');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

if (!app.requestSingleInstanceLock()) app.quit();

function serve(request) {
  const url = new URL(request.url);
  if (url.host !== 'game') return new Response('not found', { status: 404 });
  let rel = decodeURIComponent(url.pathname || '/');
  if (rel === '/' || rel === '') rel = '/index.html';
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT + path.sep)) return new Response('forbidden', { status: 403 });
  return net.fetch(pathToFileURL(full).toString());
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1728,
    height: 972,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#081214',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, 'icon_slimshi.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true
    }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://game/')) event.preventDefault();
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
  win.loadURL('app://game/index.html?dev=0');
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', serve);
  const ses = session.defaultSession;
  ses.setSpellCheckerEnabled(false);
  ses.setSpellCheckerLanguages([]);
  const inside = pathToFileURL(ROOT).toString() + '/';
  ses.webRequest.onBeforeRequest((details, callback) => {
    const allowed = /^(app|data|blob|devtools):/.test(details.url) || details.url.startsWith(inside);
    callback({ cancel: !allowed });
  });
  ses.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(permission === 'fullscreen' || permission === 'pointerLock');
  });
  createWindow();
});

app.on('second-instance', () => {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.on('window-all-closed', () => app.quit());
process.on('SIGTERM', () => app.quit());
`;

  const preloadCjs = `const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('electronBridgeSlimshi', {
  platform: process.platform,
  versions: process.versions
});
`;

  const packageJson = {
    name: 'fida-native-electron-slimshi',
    private: true,
    version: '0.1.0',
    description: 'Fida desktop shell with local assets and live cloud API bridge.',
    main: 'main.cjs',
    productName: 'Fida Native Slimshi',
    build: {
      appId: 'com.slimshi.fida.native.electron',
      directories: {
        output: 'dist_slimshi'
      },
      asar: true,
      files: ['game_slimshi/**/*', 'main.cjs', 'preload.cjs', 'icon_slimshi.png', 'icon_slimshi.ico', 'package.json'],
      mac: {
        target: ['dmg'],
        category: 'public.app-category.games',
        icon: 'icon_slimshi.png',
        artifactName: 'Fida-Native-Slimshi-${version}-${arch}.${ext}'
      },
      dmg: {
        sign: false
      },
      win: {
        target: [
          { target: 'nsis', arch: ['x64'] },
          { target: 'portable', arch: ['x64'] }
        ],
        icon: 'icon_slimshi.ico',
        artifactName: 'Fida-Native-Slimshi-${version}-${arch}.${ext}'
      },
      nsis: {
        oneClick: false,
        perMachine: false,
        allowToChangeInstallationDirectory: true,
        deleteAppDataOnUninstall: false
      }
    }
  };

  fs.writeFileSync(path.join(workspaceDir, 'main.cjs'), mainCjs, 'utf8');
  fs.writeFileSync(path.join(workspaceDir, 'preload.cjs'), preloadCjs, 'utf8');
  fs.writeFileSync(path.join(workspaceDir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf8');
}

function build() {
  const opts = parseArgs(process.argv.slice(2));
  const stageRoot = path.join(opts.cache, 'electron_stage_slimshi');
  const workspaceDir = path.join(stageRoot, 'workspace_slimshi');
  const webDir = path.join(workspaceDir, 'game_slimshi');

  fs.rmSync(stageRoot, { recursive: true, force: true });
  ensureDir(workspaceDir);
  stageWebAssets(webDir, opts.apiBase);
  writeWorkspaceFiles(workspaceDir);

  const icons = resolveIconSources();
  fs.copyFileSync(icons.png, path.join(workspaceDir, 'icon_slimshi.png'));
  if (icons.ico) fs.copyFileSync(icons.ico, path.join(workspaceDir, 'icon_slimshi.ico'));

  run('npm', ['install', '--no-audit', '--no-fund', 'electron@33.3.1', 'electron-builder@25.1.8'], workspaceDir);

  const targetArgs = process.platform === 'darwin'
    ? ['electron-builder', '--mac', 'dmg', '--win', 'nsis', 'portable']
    : process.platform === 'win32'
      ? ['electron-builder', '--win', 'nsis', 'portable']
      : ['electron-builder', '--dir'];

  run('npx', targetArgs, workspaceDir, { CSC_IDENTITY_AUTO_DISCOVERY: 'false' });

  fs.rmSync(opts.artifacts, { recursive: true, force: true });
  ensureDir(opts.artifacts);
  copyInto(path.join(workspaceDir, 'dist_slimshi'), opts.artifacts);

  console.log('[electron_slimshi] complete');
  console.log(`  api base:  ${opts.apiBase}`);
  console.log(`  artifacts: ${opts.artifacts}`);
}

build();
