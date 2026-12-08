(function () {
  const API_STORAGE_KEY = 'fida_api_base_slimshi';
  const BANNER_STYLE_ID = 'fida-appbridge-style-slimshi';
  const BANNER_ID = 'fida-appbridge-banner-slimshi';
  const DISMISS_KEY = 'fida_appbridge_banner_dismissed_slimshi_v1';
  const GLOBAL_NAME = 'fidaAppBridgeSlimshi';

  const g = typeof window !== 'undefined' ? window : globalThis;
  const d = typeof document !== 'undefined' ? document : null;
  const n = typeof navigator !== 'undefined' ? navigator : null;
  const w = typeof window !== 'undefined' ? window : null;

  function normalizeApiBase(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    return trimmed.replace(/\/+$/, '');
  }

  function safeReadStorage(key) {
    try {
      return w && w.localStorage ? w.localStorage.getItem(key) || '' : '';
    } catch (_) {
      return '';
    }
  }

  function safeWriteStorage(key, value) {
    try {
      if (w && w.localStorage) w.localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage denial in private browsing or sandboxed views.
    }
  }

  function safeMatchMedia(query) {
    try {
      return !!(w && w.matchMedia && w.matchMedia(query).matches);
    } catch (_) {
      return false;
    }
  }

  function detectRuntime() {
    const ua = (n && n.userAgent) || '';
    const isWechat = /MicroMessenger/i.test(ua);
    const isIOS = /\b(iPad|iPhone|iPod)\b/i.test(ua) || (/\bMacintosh\b/.test(ua) && n && n.maxTouchPoints > 1);
    const isAndroid = /\bAndroid\b/i.test(ua);
    const isElectron =
      /\bElectron\b/i.test(ua) ||
      !!(g.process && g.process.versions && g.process.versions.electron) ||
      !!g.electronBridgeSlimshi;
    const isTauri = !!g.__TAURI__ || !!g.__TAURI_INTERNALS__ || /\bTauri\b/i.test(ua);
    const isCapacitor = !!(g.Capacitor && typeof g.Capacitor.isNativePlatform === 'function' && g.Capacitor.isNativePlatform());
    const isStandalonePwa = safeMatchMedia('(display-mode: standalone)') || !!(n && n.standalone);
    const isNative = isElectron || isTauri || isCapacitor;
    const isMobile = isIOS || isAndroid;
    const isBrowser = !isNative;
    let channel = 'browser';

    if (isTauri) channel = 'tauri';
    else if (isElectron) channel = 'electron';
    else if (isCapacitor) channel = 'capacitor';
    else if (isWechat) channel = 'wechat';
    else if (isStandalonePwa) channel = 'pwa';
    else if (isIOS) channel = 'ios-browser';
    else if (isAndroid) channel = 'android-browser';

    return {
      ua,
      channel,
      isBrowser,
      isMobile,
      isIOS,
      isAndroid,
      isWechat,
      isStandalonePwa,
      isElectron,
      isTauri,
      isCapacitor,
      isNative
    };
  }

  function resolveApiBase() {
    const fromWindow = normalizeApiBase(g.__FIDA_API_BASE_SLIMSHI);
    if (fromWindow) return fromWindow;

    const fromQuery =
      w && w.location
        ? normalizeApiBase(new URLSearchParams(w.location.search).get('fidaApiBaseSlimshi') || '')
        : '';
    if (fromQuery) return fromQuery;

    const fromMeta = d ? normalizeApiBase((d.querySelector('meta[name="fida-api-base-slimshi"]') || {}).content || '') : '';
    if (fromMeta) return fromMeta;

    const fromStorage = normalizeApiBase(safeReadStorage(API_STORAGE_KEY));
    if (fromStorage) return fromStorage;

    return '';
  }

  const runtime = detectRuntime();
  const state = {
    runtime,
    apiBase: resolveApiBase(),
    networkPatched: false,
    bannerDismissed: safeReadStorage(DISMISS_KEY) === '1'
  };

  function rememberApiBase(nextBase) {
    const normalized = normalizeApiBase(nextBase);
    state.apiBase = normalized;
    if (normalized) {
      g.__FIDA_API_BASE_SLIMSHI = normalized;
      safeWriteStorage(API_STORAGE_KEY, normalized);
    }
    return normalized;
  }

  if (state.apiBase) rememberApiBase(state.apiBase);

  function shouldRewriteApi() {
    return !!state.apiBase && (state.runtime.isNative || !!g.__FIDA_FORCE_API_REWRITE_SLIMSHI);
  }

  function rewriteApiUrl(inputUrl) {
    if (!shouldRewriteApi() || !inputUrl || !w || !w.location) return inputUrl;
    let parsed;
    try {
      parsed = new URL(String(inputUrl), w.location.href);
    } catch (_) {
      return inputUrl;
    }
    const path = parsed.pathname || '';
    if (!/^\/api(?:\/|$)/.test(path)) return inputUrl;
    const rewritten = state.apiBase + path + (parsed.search || '') + (parsed.hash || '');
    return rewritten;
  }

  function requestAllowsBody(method) {
    const upper = String(method || 'GET').toUpperCase();
    return upper !== 'GET' && upper !== 'HEAD';
  }

  function cloneRequestWithUrl(input, nextUrl, init) {
    const method = (init && init.method) || input.method || 'GET';
    const nextInit = {
      method,
      headers: init && init.headers ? init.headers : new Headers(input.headers || {}),
      credentials: init && init.credentials !== undefined ? init.credentials : input.credentials,
      cache: init && init.cache !== undefined ? init.cache : input.cache,
      redirect: init && init.redirect !== undefined ? init.redirect : input.redirect,
      integrity: init && init.integrity !== undefined ? init.integrity : input.integrity,
      keepalive: init && init.keepalive !== undefined ? init.keepalive : input.keepalive,
      mode: init && init.mode !== undefined ? init.mode : input.mode,
      referrer: init && init.referrer !== undefined ? init.referrer : input.referrer,
      referrerPolicy: init && init.referrerPolicy !== undefined ? init.referrerPolicy : input.referrerPolicy,
      signal: init && init.signal !== undefined ? init.signal : input.signal
    };
    if ('duplex' in Request.prototype || 'duplex' in input) {
      const duplex = init && init.duplex !== undefined ? init.duplex : input.duplex;
      if (duplex !== undefined) nextInit.duplex = duplex;
    }
    if ('priority' in input) {
      const priority = init && init.priority !== undefined ? init.priority : input.priority;
      if (priority !== undefined) nextInit.priority = priority;
    }
    if (init && Object.prototype.hasOwnProperty.call(init, 'body')) {
      nextInit.body = init.body;
    } else if (requestAllowsBody(method)) {
      try {
        nextInit.body = input.clone().body;
      } catch (_) {
        // Fall back to the original request when the body stream is unavailable.
      }
    }
    return new Request(nextUrl, nextInit);
  }

  function patchFetch() {
    if (!w || typeof w.fetch !== 'function' || w.fetch.__fidaPatchedSlimshi) return;
    const originalFetch = w.fetch.bind(w);
    const patchedFetch = function (input, init) {
      try {
        if (typeof Request !== 'undefined' && input instanceof Request) {
          const nextUrl = rewriteApiUrl(input.url);
          if (nextUrl !== input.url) return originalFetch(cloneRequestWithUrl(input, nextUrl, init));
        } else if (typeof URL !== 'undefined' && input instanceof URL) {
          const nextUrl = rewriteApiUrl(input.href);
          if (nextUrl !== input.href) return originalFetch(new URL(nextUrl), init);
        } else if (typeof input === 'string') {
          const nextUrl = rewriteApiUrl(input);
          if (nextUrl !== input) return originalFetch(nextUrl, init);
        }
      } catch (_) {
        // Fall back to the original request when Request cloning is unavailable.
      }
      return originalFetch(input, init);
    };
    patchedFetch.__fidaPatchedSlimshi = true;
    w.fetch = patchedFetch;
  }

  function patchXhr() {
    if (typeof XMLHttpRequest === 'undefined') return;
    const proto = XMLHttpRequest.prototype;
    if (!proto || proto.open.__fidaPatchedSlimshi) return;
    const originalOpen = proto.open;
    proto.open = function (method, url) {
      const args = Array.prototype.slice.call(arguments);
      if (args.length > 1) args[1] = rewriteApiUrl(url);
      return originalOpen.apply(this, args);
    };
    proto.open.__fidaPatchedSlimshi = true;
  }

  function patchBeacon() {
    if (!n || typeof n.sendBeacon !== 'function' || n.sendBeacon.__fidaPatchedSlimshi) return;
    const originalSendBeacon = n.sendBeacon.bind(n);
    const patchedSendBeacon = function (url, data) {
      return originalSendBeacon(rewriteApiUrl(url), data);
    };
    patchedSendBeacon.__fidaPatchedSlimshi = true;
    n.sendBeacon = patchedSendBeacon;
  }

  function patchNetwork() {
    if (state.networkPatched) return;
    patchFetch();
    patchXhr();
    patchBeacon();
    state.networkPatched = true;
  }

  patchNetwork();

  function ensureStyles() {
    if (!d || d.getElementById(BANNER_STYLE_ID)) return;
    const style = d.createElement('style');
    style.id = BANNER_STYLE_ID;
    style.textContent = [
      '.fida-appbridge-banner-slimshi{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9999;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px 14px;border:1px solid rgba(154,212,226,.22);border-radius:18px;background:rgba(7,18,24,.92);color:#eaf4f6;box-shadow:0 12px 38px rgba(0,0,0,.32);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);font-family:var(--serif,"Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif);font-size:14px;font-weight:500;line-height:1.45;}',
      '.fida-appbridge-banner-slimshi[hidden]{display:none !important;}',
      '.fida-appbridge-copy-slimshi{display:grid;gap:4px;min-width:0;}',
      '.fida-appbridge-title-slimshi{font-size:14px;font-weight:700;letter-spacing:.01em;}',
      '.fida-appbridge-body-slimshi{font-size:12px;opacity:.86;white-space:pre-line;}',
      '.fida-appbridge-actions-slimshi{display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;}',
      '.fida-appbridge-btn-slimshi{appearance:none;border:0;border-radius:999px;padding:10px 14px;background:linear-gradient(180deg,#8fe0ff,#54c5f8);color:#041318;font-weight:800;cursor:pointer;box-shadow:0 8px 18px rgba(84,197,248,.26);}',
      '.fida-appbridge-ghost-slimshi{background:rgba(255,255,255,.08);color:#eaf4f6;box-shadow:none;}',
      'html.fida-native-slimshi,html.fida-immersive-slimshi{background:#081214;}'
    ].join('');
    d.head.appendChild(style);
  }

  function installHintModel() {
    if (!state.runtime.isMobile || state.runtime.isNative || state.runtime.isStandalonePwa) return null;
    if (state.runtime.isWechat) {
      return {
        kind: 'wechat',
        title: '在默认浏览器打开，享 60 帧全屏极速缓存',
        body: '点右上角“...” -> 选择“在浏览器打开”。\n随后可再点“添加到主屏幕”，进入本地极速全屏版。',
        actionLabel: '知道了'
      };
    }
    if (state.runtime.isIOS) {
      return {
        kind: 'ios',
        title: '添加到主屏幕，秒进全屏钓场',
        body: 'Safari 点底部分享按钮 -> “添加到主屏幕”。\n以后从桌面进入，可获得更稳的全屏与缓存体验。',
        actionLabel: '了解步骤'
      };
    }
    if (state.runtime.isAndroid) {
      return {
        kind: 'android',
        title: '安装到桌面，像原生 App 一样秒开',
        body: 'Chrome 点右上角菜单 -> “安装应用”或“添加到主屏幕”。\n再次进入可获得全屏与本地缓存加速。',
        actionLabel: '知道了'
      };
    }
    return {
      kind: 'mobile-browser',
      title: '切到系统浏览器，开启极速全屏版',
      body: '建议使用 Safari / Chrome 打开，并添加到主屏幕，体验更好的 3D 帧率与缓存命中。',
      actionLabel: '知道了'
    };
  }

  function dismissInstallHint() {
    state.bannerDismissed = true;
    safeWriteStorage(DISMISS_KEY, '1');
    if (!d) return;
    const node = d.getElementById(BANNER_ID);
    if (node) node.hidden = true;
  }

  function showInstallHint(options) {
    const model = Object.assign({}, installHintModel(), options || {});
    if (!model || !d || state.bannerDismissed) return null;
    ensureStyles();

    let root = d.getElementById(BANNER_ID);
    if (!root) {
      root = d.createElement('aside');
      root.id = BANNER_ID;
      root.className = 'fida-appbridge-banner-slimshi';
      root.innerHTML =
        '<div class="fida-appbridge-copy-slimshi">' +
        '<div class="fida-appbridge-title-slimshi"></div>' +
        '<div class="fida-appbridge-body-slimshi"></div>' +
        '</div>' +
        '<div class="fida-appbridge-actions-slimshi">' +
        '<button type="button" class="fida-appbridge-btn-slimshi" data-role="ack"></button>' +
        '<button type="button" class="fida-appbridge-btn-slimshi fida-appbridge-ghost-slimshi" data-role="dismiss">稍后</button>' +
        '</div>';
      d.body.appendChild(root);
    }

    root.querySelector('.fida-appbridge-title-slimshi').textContent = model.title || '';
    root.querySelector('.fida-appbridge-body-slimshi').textContent = model.body || '';
    root.querySelector('[data-role="ack"]').textContent = model.actionLabel || '知道了';
    root.querySelector('[data-role="ack"]').onclick = function () {
      if (typeof model.onAcknowledge === 'function') model.onAcknowledge(model, bridge);
      dismissInstallHint();
    };
    root.querySelector('[data-role="dismiss"]').onclick = dismissInstallHint;
    root.hidden = false;
    return root;
  }

  function mountInstallHint(target, options) {
    const model = Object.assign({}, installHintModel(), options || {});
    if (!model || !d) return null;
    const host =
      typeof target === 'string'
        ? d.querySelector(target)
        : target && target.nodeType === 1
          ? target
          : null;
    if (!host) return showInstallHint(model);

    ensureStyles();
    host.innerHTML = '';
    const root = d.createElement('section');
    root.className = 'fida-appbridge-banner-slimshi';
    root.style.position = 'relative';
    root.style.left = 'auto';
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    root.innerHTML =
      '<div class="fida-appbridge-copy-slimshi">' +
      '<div class="fida-appbridge-title-slimshi"></div>' +
      '<div class="fida-appbridge-body-slimshi"></div>' +
      '</div>' +
      '<div class="fida-appbridge-actions-slimshi">' +
      '<button type="button" class="fida-appbridge-btn-slimshi" data-role="ack"></button>' +
      '</div>';
    root.querySelector('.fida-appbridge-title-slimshi').textContent = model.title || '';
    root.querySelector('.fida-appbridge-body-slimshi').textContent = model.body || '';
    root.querySelector('[data-role="ack"]').textContent = model.actionLabel || '知道了';
    root.querySelector('[data-role="ack"]').onclick = function () {
      if (typeof model.onAcknowledge === 'function') model.onAcknowledge(model, bridge);
    };
    host.appendChild(root);
    return root;
  }

  function requestFullscreen() {
    if (!d) return Promise.resolve(false);
    const el = d.documentElement;
    if (!el) return Promise.resolve(false);
    try {
      if (el.requestFullscreen) return Promise.resolve(el.requestFullscreen()).then(() => true).catch(() => false);
      if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
        return Promise.resolve(true);
      }
    } catch (_) {
      return Promise.resolve(false);
    }
    return Promise.resolve(false);
  }

  function vibrate(kind) {
    const map = { light: 10, medium: 20, heavy: 35, success: [18, 30, 18], warning: [24, 40, 24] };
    const pattern = map[kind] || map.light;
    try {
      const haptics = g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.Haptics;
      if (haptics && typeof haptics.impact === 'function') {
        const style = kind === 'heavy' ? 'HEAVY' : kind === 'medium' ? 'MEDIUM' : 'LIGHT';
        return Promise.resolve(haptics.impact({ style: style }));
      }
    } catch (_) {
      // Fall through to the web vibration API.
    }
    if (n && typeof n.vibrate === 'function') n.vibrate(pattern);
    return Promise.resolve(true);
  }

  function updateDomFlags() {
    if (!d || !d.documentElement) return;
    d.documentElement.classList.toggle('fida-native-slimshi', state.runtime.isNative);
    d.documentElement.classList.toggle('fida-immersive-slimshi', state.runtime.isNative || state.runtime.isStandalonePwa);
    d.documentElement.dataset.fidaRuntimeSlimshi = state.runtime.channel;
  }

  updateDomFlags();

  const bridge = {
    version: '1.0.0',
    state,
    runtime: state.runtime,
    getRuntimeInfo: function () {
      return Object.assign({}, state.runtime, { apiBase: state.apiBase });
    },
    getApiBase: function () {
      return state.apiBase;
    },
    setApiBase: rememberApiBase,
    apiUrl: function (path) {
      const suffix = String(path || '').replace(/^\/+/, '');
      if (!state.apiBase) return suffix ? '/'.concat(suffix) : '';
      return state.apiBase + '/' + suffix;
    },
    rewriteApiUrl: rewriteApiUrl,
    patchNetwork: patchNetwork,
    shouldRewriteApi: shouldRewriteApi,
    getInstallHint: installHintModel,
    showInstallHint: showInstallHint,
    mountInstallHint: mountInstallHint,
    dismissInstallHint: dismissInstallHint,
    requestFullscreen: requestFullscreen,
    vibrate: vibrate
  };

  g[GLOBAL_NAME] = bridge;
  g.__FIDA_RUNTIME_SLIMSHI = state.runtime;
})();
