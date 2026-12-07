(function (root) {
  'use strict';

  var STYLE_ID = 'fishloader-slimshi-style';
  var AUTO_INIT_KEY = '__fishloaderSlimshiAutoInit';
  var BODY_OBSERVER_KEY = '__fishloaderSlimshiBodyObserver';
  var CLEANUP_TIMER_KEY = '__fishloaderSlimshiCleanupTimer';
  var activeBindings = new Set();
  var activeToasts = new Set();

  function hasDocument() {
    return typeof document !== 'undefined' && !!document.createElement;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function toNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function createEl(tag, className) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  function onceFrame(fn) {
    if (!hasDocument()) return;
    (root.requestAnimationFrame || root.setTimeout)(fn);
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      root.setTimeout(resolve, ms);
    });
  }

  function parseProgressFromFill(fill) {
    if (!fill) return null;
    var width = (fill.style && fill.style.width) || fill.getAttribute('style') || '';
    var match = /(-?\d+(?:\.\d+)?)%/.exec(width);
    if (!match) return null;
    return clamp(parseFloat(match[1]) / 100, 0, 1);
  }

  function defaultBilingualLabel(labelZh, labelEn) {
    return {
      zh: labelZh || '正在温柔候鱼…',
      en: labelEn || 'Waiting for the water to settle'
    };
  }

  function fishCoreSvg(type) {
    if (type === 'koi') {
      return (
        '<svg viewBox="0 0 108 56" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="fishloader-koi-body" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#fffaf4"/>' +
              '<stop offset="58%" stop-color="#fff1ea"/>' +
              '<stop offset="100%" stop-color="#ffd9cc"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path d="M25 29c0-10 14-18 33-18 17 0 31 6 36 14 6 0 11-2 14-5-1 7-5 12-10 15 1 4 0 8-2 11-3-4-7-6-11-7-6 7-18 11-31 11-17 0-29-8-29-21z" fill="url(#fishloader-koi-body)"/>' +
          '<path d="M49 13c6-5 16-6 22-3-2 6-7 11-12 13-6-1-10-4-10-10z" fill="#ef8662" opacity=".92"/>' +
          '<path d="M36 31c7 0 15 4 18 10-7 4-18 3-24-2 1-5 3-8 6-8z" fill="#ee9069" opacity=".9"/>' +
          '<path d="M64 28c6-3 15-2 21 3-5 5-13 7-19 6-4-2-5-6-2-9z" fill="#d84e3a" opacity=".78"/>' +
          '<path d="M40 23c-5 1-9 5-10 10-4-1-7-4-9-8 4-4 11-4 19-2z" fill="#fffdf8" opacity=".88"/>' +
          '<path d="M72 18c4 1 7 4 8 8-4 0-7-1-10-3-1-2 0-4 2-5z" fill="#f3b896" opacity=".92"/>' +
          '<circle cx="34.5" cy="27.5" r="2.2" fill="#243845"/>' +
          '<path d="M28 31c2 2 4 3 6 2" fill="none" stroke="#d2816a" stroke-linecap="round" stroke-width="1.8"/>' +
          '<path d="M26 27c-4-2-8-1-10 3 3 1 7 2 10 0" fill="#fffefb" opacity=".82"/>' +
        '</svg>'
      );
    }

    if (type === 'crucian') {
      return (
        '<svg viewBox="0 0 108 56" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="fishloader-crucian-body" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#fff4dd"/>' +
              '<stop offset="55%" stop-color="#f6db9f"/>' +
              '<stop offset="100%" stop-color="#eab665"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<path d="M26 29c0-11 13-19 31-19 17 0 31 7 37 17 5 0 10-2 13-5-1 7-4 12-9 14 1 4 1 8-1 11-4-4-7-6-11-7-6 7-18 11-31 11-17 0-29-8-29-22z" fill="url(#fishloader-crucian-body)"/>' +
          '<path d="M40 14c8-4 20-5 28 0-3 7-10 11-18 12-7-2-11-6-10-12z" fill="#c68e2b" opacity=".94"/>' +
          '<path d="M37 33c8-1 16 3 19 9-7 5-18 4-25-1 1-4 3-7 6-8z" fill="#f8dfaf" opacity=".9"/>' +
          '<path d="M65 27c6-2 15 0 20 5-6 4-13 5-19 4-3-3-3-6-1-9z" fill="#f3ca86" opacity=".84"/>' +
          '<path d="M45 25c-5 0-8 4-9 9-4-1-7-4-8-7 4-4 10-5 17-2z" fill="#fff6de" opacity=".78"/>' +
          '<circle cx="35" cy="27.5" r="2.25" fill="#2f3c43"/>' +
          '<path d="M28.5 31.2c2.2 1.8 4.3 2.5 6.4 1.5" fill="none" stroke="#d1943f" stroke-linecap="round" stroke-width="1.8"/>' +
          '<path d="M27 27c-4-1-8 0-10 4 3 1 7 1 10-1" fill="#fef4d4" opacity=".78"/>' +
        '</svg>'
      );
    }

    return (
      '<svg viewBox="0 0 108 56" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="fishloader-creek-body" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#e8fff8"/>' +
            '<stop offset="56%" stop-color="#bfe7d8"/>' +
            '<stop offset="100%" stop-color="#8ecdbd"/>' +
          '</linearGradient>' +
        '</defs>' +
        '<path d="M24 28c0-10 14-18 32-18 17 0 31 6 37 15 5-1 10-2 13-5-1 7-4 12-9 15 1 4 1 8-1 11-4-4-8-6-12-7-6 7-18 11-31 11-17 0-29-8-29-22z" fill="url(#fishloader-creek-body)"/>' +
        '<path d="M41 14c9-4 20-4 27 1-3 6-9 10-16 11-7-2-11-6-11-12z" fill="#5bb2a0" opacity=".9"/>' +
        '<path d="M38 33c7-1 16 3 19 9-6 5-17 4-24-1 1-4 2-7 5-8z" fill="#d5f3ea" opacity=".88"/>' +
        '<path d="M67 27c7-2 15 1 20 6-5 4-13 5-19 3-3-2-3-6-1-9z" fill="#8bcdb7" opacity=".82"/>' +
        '<path d="M45 24c-4 1-8 4-9 9-4-1-7-4-8-7 4-4 9-5 17-2z" fill="#f2fff8" opacity=".72"/>' +
        '<circle cx="34.5" cy="27" r="2.2" fill="#28424a"/>' +
        '<path d="M28.2 30.8c2.3 1.9 4.6 2.6 6.4 1.5" fill="none" stroke="#5da894" stroke-linecap="round" stroke-width="1.8"/>' +
        '<path d="M26 26.8c-4-1-8 .2-10 4 3 1 7 .9 10-1.1" fill="#effdf7" opacity=".76"/>' +
      '</svg>'
    );
  }

  function fishTailSvg(type) {
    if (type === 'koi') {
      return (
        '<svg viewBox="0 0 30 28" aria-hidden="true">' +
          '<path d="M28 14C18 12 12 7 6 2 3 7 2 11 2 14s1 7 4 12c6-5 12-10 22-12z" fill="#f4a086"/>' +
          '<path d="M17 7c-3 4-5 8-5 14" fill="none" stroke="#fff7f2" stroke-linecap="round" stroke-width="1.6" opacity=".75"/>' +
        '</svg>'
      );
    }

    if (type === 'crucian') {
      return (
        '<svg viewBox="0 0 30 28" aria-hidden="true">' +
          '<path d="M28 14C17 12 11 8 6 3 3 7 2 11 2 14s1 7 4 11c5-4 11-8 22-11z" fill="#efc171"/>' +
          '<path d="M17 7c-2.8 4-4.8 8-5 13.5" fill="none" stroke="#fff1cf" stroke-linecap="round" stroke-width="1.6" opacity=".72"/>' +
        '</svg>'
      );
    }

    return (
      '<svg viewBox="0 0 30 28" aria-hidden="true">' +
        '<path d="M28 14C18 12 12 7 6 2.5 3.2 7 2 11 2 14s1.2 7 4 11.5c5.8-4.5 11.8-9 22-11.5z" fill="#8dcebe"/>' +
        '<path d="M17 7c-2.8 4-4.6 8.1-5 13.5" fill="none" stroke="#e9fff7" stroke-linecap="round" stroke-width="1.6" opacity=".7"/>' +
      '</svg>'
    );
  }

  function scoutMarkup(type, role) {
    return (
      '<span class="fishloader-scout fishloader-scout--' + role + '">' +
        '<span class="fishloader-ripple fishloader-ripple--one"></span>' +
        '<span class="fishloader-ripple fishloader-ripple--two"></span>' +
        '<span class="fishloader-droplet fishloader-droplet--one"></span>' +
        '<span class="fishloader-droplet fishloader-droplet--two"></span>' +
        '<span class="fishloader-hop">' +
          '<span class="fishloader-fish fishloader-fish--' + type + '">' +
            '<span class="fishloader-tail">' + fishTailSvg(type) + '</span>' +
            '<span class="fishloader-core">' + fishCoreSvg(type) + '</span>' +
          '</span>' +
        '</span>' +
      '</span>'
    );
  }

  function createSteamMarkup() {
    return (
      '<span class="fishloader-steam fishloader-steam--one"></span>' +
      '<span class="fishloader-steam fishloader-steam--two"></span>' +
      '<span class="fishloader-steam fishloader-steam--three"></span>'
    );
  }

  function ensureStyles() {
    if (!hasDocument() || document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      '.fishloader-widget{' +
        '--fish-progress:.18;' +
        '--fish-lead-x:24%;' +
        '--fish-ink:var(--ink,#1d3a50);' +
        '--fish-ink-soft:var(--ink-2,#38536d);' +
        '--fish-card-a:rgba(251,254,255,.94);' +
        '--fish-card-b:rgba(238,248,251,.9);' +
        '--fish-water-a:rgba(183,225,247,.88);' +
        '--fish-water-b:rgba(179,233,214,.9);' +
        '--fish-water-c:rgba(234,248,255,.74);' +
        '--fish-glass:rgba(255,255,255,.52);' +
        '--fish-shadow:0 18px 46px rgba(13,42,64,.18),0 1px 0 rgba(255,255,255,.84) inset;' +
        'position:relative;display:grid;gap:12px;min-width:min(430px,88vw);padding:16px 18px 14px;border-radius:28px;' +
        'background:linear-gradient(180deg,var(--fish-card-a),var(--fish-card-b));box-shadow:var(--fish-shadow);overflow:visible;' +
        'isolation:isolate;color:var(--fish-ink);pointer-events:none;font-family:var(--serif,"PingFang SC","Noto Serif SC",serif);' +
      '}' +
      '.fishloader-widget::before{' +
        'content:"";position:absolute;inset:1px;border-radius:27px;' +
        'background:linear-gradient(180deg,rgba(255,255,255,.5),rgba(255,255,255,0) 48%),radial-gradient(circle at 18% 0,rgba(255,255,255,.42),rgba(255,255,255,0) 34%);' +
        'opacity:.95;pointer-events:none;' +
      '}' +
      '.fishloader-widget::after{' +
        'content:"";position:absolute;inset:10px;border-radius:24px;pointer-events:none;' +
        'box-shadow:0 0 0 1px rgba(163,210,230,.12) inset;' +
      '}' +
      '.fishloader-widget.is-compact{min-width:min(350px,82vw);padding:8px 10px 10px;border-radius:24px;gap:8px;}' +
      '.fishloader-widget[data-variant="overlay"]{' +
        '--fish-card-a:rgba(255,255,255,.07);--fish-card-b:rgba(255,255,255,.02);--fish-ink:#f6fafc;--fish-ink-soft:rgba(240,247,252,.82);' +
        'background:transparent;box-shadow:none;padding:0;min-width:0;' +
      '}' +
      '.fishloader-widget[data-variant="overlay"]::before,.fishloader-widget[data-variant="overlay"]::after{display:none;}' +
      '.fishloader-stage-shell{position:relative;display:grid;gap:8px;}' +
      '.fishloader-stage{' +
        'position:relative;height:90px;padding:0 6px 8px;overflow:visible;' +
      '}' +
      '.fishloader-widget.is-compact .fishloader-stage{height:74px;padding:0 4px 5px;}' +
      '.fishloader-track{' +
        'position:absolute;left:8px;right:8px;bottom:2px;height:28px;border-radius:999px;overflow:hidden;' +
        'background:linear-gradient(180deg,rgba(249,253,255,.58),rgba(225,243,250,.38));' +
        'box-shadow:0 0 0 1px rgba(168,212,230,.24) inset,0 6px 20px rgba(84,150,178,.12);' +
        'backdrop-filter:blur(16px) saturate(1.06);' +
      '}' +
      '.fishloader-track::before{' +
        'content:"";position:absolute;inset:0;border-radius:inherit;' +
        'background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 44%),radial-gradient(circle at 18% 120%,rgba(160,220,246,.2),rgba(160,220,246,0) 42%);' +
      '}' +
      '.fishloader-fill{' +
        'position:absolute;inset:0;border-radius:inherit;transform-origin:left center;transform:scaleX(var(--fish-progress));opacity:.98;' +
        'background:linear-gradient(90deg,var(--fish-water-a) 0%,var(--fish-water-b) 56%,var(--fish-water-c) 100%);' +
        'box-shadow:0 0 24px rgba(118,201,228,.22);transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .24s ease;' +
        'will-change:transform,opacity;' +
      '}' +
      '.fishloader-front-glow{' +
        'position:absolute;left:16px;bottom:0;width:78px;height:38px;border-radius:999px;' +
        'background:radial-gradient(circle at 50% 52%,rgba(226,249,255,.92),rgba(183,228,241,.55) 54%,rgba(183,228,241,0) 76%);' +
        'transform:translate3d(calc(var(--fish-lead-x) - 38px),0,0);opacity:.88;' +
        'transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .24s ease;will-change:transform,opacity;pointer-events:none;' +
      '}' +
      '.fishloader-squad{' +
        'position:absolute;left:16px;bottom:12px;width:0;height:0;' +
        'transform:translate3d(calc(var(--fish-lead-x) - 18px),0,0);transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .24s ease;' +
        'will-change:transform,opacity;pointer-events:none;' +
      '}' +
      '.fishloader-widget.is-indeterminate .fishloader-fill{transform:scaleX(.42);opacity:.92;}' +
      '.fishloader-widget.is-indeterminate .fishloader-front-glow{opacity:.94;}' +
      '.fishloader-widget.is-indeterminate .fishloader-squad{transform:translate3d(calc(52% - 18px),0,0);}' +
      '.fishloader-scout{' +
        'position:absolute;left:0;bottom:0;display:block;width:0;height:0;pointer-events:none;' +
      '}' +
      '.fishloader-scout--tail{transform:translate3d(-112px,6px,0);}' +
      '.fishloader-scout--mid{transform:translate3d(-62px,2px,0);}' +
      '.fishloader-scout--lead{transform:translate3d(0,0,0);}' +
      '.fishloader-hop{' +
        'position:absolute;left:-18px;bottom:0;display:block;will-change:transform,opacity;' +
      '}' +
      '.fishloader-scout--lead .fishloader-hop{animation:fishloader-hop-lead 2.3s cubic-bezier(.27,.82,.29,1) infinite;}' +
      '.fishloader-scout--mid .fishloader-hop{animation:fishloader-hop-mid 2.3s cubic-bezier(.27,.82,.29,1) -.62s infinite;}' +
      '.fishloader-scout--tail .fishloader-hop{animation:fishloader-hop-tail 2.3s cubic-bezier(.27,.82,.29,1) -1.16s infinite;}' +
      '.fishloader-fish{' +
        'position:relative;display:block;width:52px;height:30px;transform-origin:32px 16px;animation:fishloader-fish-breath 2.3s ease-in-out infinite;' +
        'will-change:transform,opacity;' +
      '}' +
      '.fishloader-widget.is-compact .fishloader-fish{width:46px;height:26px;}' +
      '.fishloader-core,.fishloader-tail{position:absolute;display:block;will-change:transform,opacity;}' +
      '.fishloader-core{left:10px;top:3px;width:42px;height:24px;z-index:2;animation:fishloader-fish-body 2.3s ease-in-out infinite;}' +
      '.fishloader-tail{left:-6px;top:8px;width:20px;height:18px;transform-origin:86% 50%;z-index:1;animation:fishloader-tail-swish 1.2s ease-in-out infinite;}' +
      '.fishloader-core svg,.fishloader-tail svg{display:block;width:100%;height:100%;}' +
      '.fishloader-scout--mid .fishloader-fish{transform:scale(.92);opacity:.96;}' +
      '.fishloader-scout--tail .fishloader-fish{transform:scale(.84);opacity:.9;}' +
      '.fishloader-ripple,.fishloader-droplet{' +
        'position:absolute;display:block;will-change:transform,opacity;pointer-events:none;' +
      '}' +
      '.fishloader-ripple{' +
        'left:-14px;bottom:-4px;width:30px;height:10px;border-radius:999px;background:rgba(235,252,255,.8);mix-blend-mode:screen;opacity:0;' +
      '}' +
      '.fishloader-ripple--two{width:40px;height:14px;left:-19px;bottom:-6px;}' +
      '.fishloader-scout--lead .fishloader-ripple{animation:fishloader-ripple 2.3s ease-out infinite;}' +
      '.fishloader-scout--mid .fishloader-ripple{animation:fishloader-ripple 2.3s ease-out -.62s infinite;}' +
      '.fishloader-scout--tail .fishloader-ripple{animation:fishloader-ripple 2.3s ease-out -1.16s infinite;}' +
      '.fishloader-droplet{' +
        'width:7px;height:7px;border-radius:999px;background:rgba(245,253,255,.92);opacity:0;' +
      '}' +
      '.fishloader-droplet--one{left:1px;bottom:4px;}' +
      '.fishloader-droplet--two{left:12px;bottom:1px;width:5px;height:5px;}' +
      '.fishloader-scout--lead .fishloader-droplet--one{animation:fishloader-droplet-a 2.3s ease-out infinite;}' +
      '.fishloader-scout--lead .fishloader-droplet--two{animation:fishloader-droplet-b 2.3s ease-out .05s infinite;}' +
      '.fishloader-scout--mid .fishloader-droplet--one{animation:fishloader-droplet-a 2.3s ease-out -.62s infinite;}' +
      '.fishloader-scout--mid .fishloader-droplet--two{animation:fishloader-droplet-b 2.3s ease-out -.57s infinite;}' +
      '.fishloader-scout--tail .fishloader-droplet--one{animation:fishloader-droplet-a 2.3s ease-out -1.16s infinite;}' +
      '.fishloader-scout--tail .fishloader-droplet--two{animation:fishloader-droplet-b 2.3s ease-out -1.11s infinite;}' +
      '.fishloader-meta{' +
        'position:relative;z-index:2;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:end;' +
      '}' +
      '.fishloader-copy{min-width:0;display:grid;gap:2px;}' +
      '.fishloader-kicker{' +
        'font:600 10.5px/1.2 var(--formal,"Inter",serif);letter-spacing:.28em;text-transform:uppercase;color:rgba(73,119,150,.9);' +
      '}' +
      '.fishloader-label-zh{' +
        'font:700 16px/1.24 var(--serif,"PingFang SC","Noto Serif SC",serif);letter-spacing:.02em;color:var(--fish-ink);' +
      '}' +
      '.fishloader-label-en{' +
        'font:500 11.5px/1.3 var(--formal,"Inter",serif);letter-spacing:.1em;color:var(--fish-ink-soft);text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;' +
      '}' +
      '.fishloader-value{' +
        'align-self:center;justify-self:end;padding:7px 12px 6px;border-radius:999px;background:rgba(255,255,255,.56);' +
        'box-shadow:0 0 0 1px rgba(164,212,228,.18) inset;font:700 12px/1 var(--formal,"Inter",serif);letter-spacing:.14em;color:#3e6e8e;white-space:nowrap;' +
      '}' +
      '.fishloader-widget.is-compact .fishloader-meta{gap:8px;}' +
      '.fishloader-widget.is-compact .fishloader-kicker{font-size:9.5px;}' +
      '.fishloader-widget.is-compact .fishloader-label-zh{font-size:13px;}' +
      '.fishloader-widget.is-compact .fishloader-label-en{font-size:10px;letter-spacing:.08em;}' +
      '.fishloader-widget.is-compact .fishloader-value{padding:6px 10px 5px;font-size:11px;}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-track{' +
        'background:linear-gradient(180deg,rgba(248,252,255,.16),rgba(226,245,251,.08));box-shadow:0 0 0 1px rgba(214,235,246,.12) inset,0 10px 28px rgba(0,0,0,.18);' +
      '}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-meta{' +
        'padding:8px 12px 0;align-items:center;' +
      '}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-kicker{color:rgba(223,240,249,.78);}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-label-zh{color:#f6fbfd;}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-label-en{color:rgba(240,247,252,.72);}' +
      '.fishloader-widget[data-variant="overlay"] .fishloader-value{' +
        'background:rgba(255,255,255,.1);box-shadow:0 0 0 1px rgba(244,249,252,.12) inset;color:#ebf9ff;' +
      '}' +
      '.fishloader-widget[data-variant="cook"]{' +
        '--fish-card-a:rgba(252,248,241,.94);--fish-card-b:rgba(244,237,226,.9);--fish-ink:#302216;--fish-ink-soft:#725b43;' +
        '--fish-water-a:rgba(206,231,247,.88);--fish-water-b:rgba(192,225,198,.88);--fish-water-c:rgba(255,246,226,.74);' +
        'padding:18px 18px 16px;box-shadow:0 22px 58px rgba(61,38,19,.18),0 1px 0 rgba(255,255,255,.72) inset;' +
      '}' +
      '.fishloader-widget[data-variant="cook"] .fishloader-kicker{color:#b08655;}' +
      '.fishloader-widget[data-variant="cook"] .fishloader-value{background:rgba(255,255,255,.42);color:#8f6c43;}' +
      '.fishloader-cook-decor{' +
        'position:absolute;right:18px;top:-2px;width:70px;height:48px;pointer-events:none;' +
      '}' +
      '.fishloader-steam{' +
        'position:absolute;bottom:6px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.68),rgba(255,255,255,.04));opacity:0;will-change:transform,opacity;' +
      '}' +
      '.fishloader-steam--one{left:14px;width:12px;height:34px;animation:fishloader-steam-rise 2.4s ease-in-out infinite;}' +
      '.fishloader-steam--two{left:31px;width:10px;height:28px;animation:fishloader-steam-rise 2.4s ease-in-out -.8s infinite;}' +
      '.fishloader-steam--three{left:48px;width:9px;height:24px;animation:fishloader-steam-rise 2.4s ease-in-out -1.4s infinite;}' +
      '.fishloader-widget:not([data-variant="cook"]) .fishloader-cook-decor{display:none;}' +
      '.fishloader-hook{pointer-events:none;}' +
      '.fishloader-hook--boot{width:min(360px,78vw);margin:18px auto 8px;}' +
      '.fishloader-hook--curtain{width:min(370px,76vw);margin:2px auto 4px;}' +
      '#cook-prep.fishloader-cook-host{' +
        'background:radial-gradient(circle at 50% 22%,rgba(255,250,244,.58),rgba(245,234,217,.16) 52%,rgba(232,214,188,0) 76%);' +
      '}' +
      '#cook-prep.fishloader-cook-host .fishloader-cook-shell{' +
        'display:grid;place-items:center;max-width:min(430px,88vw);padding:20px;' +
      '}' +
      '.fishloader-toast{' +
        'position:fixed;inset:0;z-index:84;display:grid;place-items:center;padding:24px;' +
        'background:radial-gradient(circle at 50% 18%,rgba(239,249,255,.2),rgba(6,16,24,.5) 52%,rgba(5,12,18,.72) 100%);' +
        'backdrop-filter:blur(12px) saturate(1.02);opacity:0;transition:opacity .28s ease;pointer-events:auto;' +
      '}' +
      '.fishloader-toast.is-visible{opacity:1;}' +
      '.fishloader-toast-panel{max-width:min(460px,90vw);}' +
      '@keyframes fishloader-hop-lead{' +
        '0%,100%{transform:translate3d(0,0,0) rotate(-8deg) scale(1);}22%{transform:translate3d(12px,-34px,0) rotate(-4deg) scale(1.01);}46%{transform:translate3d(28px,-76px,0) rotate(6deg) scale(1.02);}66%{transform:translate3d(34px,-30px,0) rotate(13deg) scale(.99);}82%{transform:translate3d(40px,-7px,0) rotate(7deg) scale(1);}' +
      '}' +
      '@keyframes fishloader-hop-mid{' +
        '0%,100%{transform:translate3d(0,0,0) rotate(-11deg) scale(1);}20%{transform:translate3d(10px,-24px,0) rotate(-5deg) scale(1.01);}42%{transform:translate3d(21px,-54px,0) rotate(5deg) scale(1.02);}65%{transform:translate3d(28px,-18px,0) rotate(11deg) scale(.99);}80%{transform:translate3d(34px,-4px,0) rotate(6deg) scale(1);}' +
      '}' +
      '@keyframes fishloader-hop-tail{' +
        '0%,100%{transform:translate3d(0,0,0) rotate(-14deg) scale(1);}18%{transform:translate3d(8px,-18px,0) rotate(-7deg) scale(1.01);}38%{transform:translate3d(18px,-42px,0) rotate(4deg) scale(1.02);}63%{transform:translate3d(25px,-12px,0) rotate(10deg) scale(.99);}82%{transform:translate3d(30px,-2px,0) rotate(5deg) scale(1);}' +
      '}' +
      '@keyframes fishloader-tail-swish{' +
        '0%,100%{transform:rotate(8deg) scaleX(1);}30%{transform:rotate(-18deg) scaleX(.86);}55%{transform:rotate(13deg) scaleX(1.04);}82%{transform:rotate(-8deg) scaleX(.92);}' +
      '}' +
      '@keyframes fishloader-fish-body{' +
        '0%,100%{transform:rotate(-1deg) translate3d(0,0,0);}38%{transform:rotate(4deg) translate3d(1px,-1px,0);}68%{transform:rotate(-2deg) translate3d(-1px,0,0);}' +
      '}' +
      '@keyframes fishloader-fish-breath{' +
        '0%,100%{transform:scale(1) rotate(0deg);}48%{transform:scale(1.02,.985) rotate(1deg);}' +
      '}' +
      '@keyframes fishloader-ripple{' +
        '0%,54%,100%{transform:translate3d(0,0,0) scale(.58);opacity:0;}63%{transform:translate3d(0,0,0) scale(.72);opacity:.66;}83%{transform:translate3d(0,0,0) scale(1.7);opacity:0;}' +
      '}' +
      '@keyframes fishloader-droplet-a{' +
        '0%,56%,100%{transform:translate3d(0,0,0) scale(.5);opacity:0;}62%{transform:translate3d(-4px,-12px,0) scale(1);opacity:.88;}84%{transform:translate3d(-10px,-28px,0) scale(.3);opacity:0;}' +
      '}' +
      '@keyframes fishloader-droplet-b{' +
        '0%,56%,100%{transform:translate3d(0,0,0) scale(.4);opacity:0;}64%{transform:translate3d(3px,-10px,0) scale(.92);opacity:.82;}84%{transform:translate3d(10px,-24px,0) scale(.2);opacity:0;}' +
      '}' +
      '@keyframes fishloader-steam-rise{' +
        '0%{transform:translate3d(0,4px,0) scale(.76,.64);opacity:0;}' +
        '22%{opacity:.44;}' +
        '60%{transform:translate3d(6px,-14px,0) scale(1,.92);opacity:.22;}' +
        '100%{transform:translate3d(12px,-28px,0) scale(1.1,1.08);opacity:0;}' +
      '}' +
      '@media (max-width:640px){' +
        '.fishloader-widget{min-width:min(94vw,420px);padding:14px 14px 12px;}' +
        '.fishloader-stage{height:80px;}' +
        '.fishloader-label-zh{font-size:15px;}' +
        '.fishloader-label-en{letter-spacing:.06em;}' +
        '.fishloader-hook--boot,.fishloader-hook--curtain{width:min(92vw,360px);}' +
      '}';
    (document.head || document.documentElement).appendChild(style);
  }

  function createFishProgressWidget(options) {
    if (!hasDocument()) return null;
    ensureStyles();

    var opts = options || {};
    var labels = defaultBilingualLabel(opts.labelZh, opts.labelEn);
    var compact = !!opts.compact;
    var variant = opts.variant || 'card';
    var rootEl = createEl('section', 'fishloader-widget');
    rootEl.dataset.variant = variant;
    rootEl.setAttribute('role', 'progressbar');
    rootEl.setAttribute('aria-live', 'polite');
    if (compact) rootEl.classList.add('is-compact');

    rootEl.innerHTML =
      '<div class="fishloader-stage-shell">' +
        '<div class="fishloader-stage">' +
          '<div class="fishloader-track"><div class="fishloader-fill"></div></div>' +
          '<div class="fishloader-front-glow"></div>' +
          '<div class="fishloader-squad">' +
            scoutMarkup('creek', 'tail') +
            scoutMarkup('crucian', 'mid') +
            scoutMarkup('koi', 'lead') +
          '</div>' +
        '</div>' +
        '<div class="fishloader-cook-decor" aria-hidden="true">' + createSteamMarkup() + '</div>' +
      '</div>' +
      '<div class="fishloader-meta">' +
        '<div class="fishloader-copy">' +
          '<div class="fishloader-kicker">' + (opts.kicker || 'SPRING WATER STREAM') + '</div>' +
          '<div class="fishloader-label-zh"></div>' +
          '<div class="fishloader-label-en"></div>' +
        '</div>' +
        '<div class="fishloader-value"></div>' +
      '</div>';

    var labelZhEl = rootEl.querySelector('.fishloader-label-zh');
    var labelEnEl = rootEl.querySelector('.fishloader-label-en');
    var valueEl = rootEl.querySelector('.fishloader-value');
    var state = {
      progress: clamp(toNumber(opts.progress, compact ? 0.15 : 0.18), 0, 1),
      indeterminate: !!opts.indeterminate
    };

    function renderAria() {
      if (state.indeterminate) {
        rootEl.removeAttribute('aria-valuenow');
        rootEl.removeAttribute('aria-valuemin');
        rootEl.removeAttribute('aria-valuemax');
        rootEl.setAttribute('aria-valuetext', labels.zh);
      } else {
        rootEl.setAttribute('aria-valuemin', '0');
        rootEl.setAttribute('aria-valuemax', '100');
        rootEl.setAttribute('aria-valuenow', String(Math.round(state.progress * 100)));
        rootEl.setAttribute('aria-valuetext', Math.round(state.progress * 100) + '%');
      }
    }

    function renderLabels() {
      labelZhEl.textContent = labels.zh;
      labelEnEl.textContent = labels.en;
    }

    function renderProgress() {
      rootEl.style.setProperty('--fish-progress', String(state.indeterminate ? 0.42 : state.progress));
      rootEl.style.setProperty('--fish-lead-x', state.indeterminate ? '52%' : (10 + state.progress * 80).toFixed(2) + '%');
      valueEl.textContent = state.indeterminate ? '...' : Math.round(state.progress * 100) + '%';
      rootEl.classList.toggle('is-indeterminate', state.indeterminate);
      renderAria();
    }

    var controller = {
      el: rootEl,
      getProgress: function () {
        return state.progress;
      },
      setProgress: function (progress) {
        state.progress = clamp(toNumber(progress, state.progress), 0, 1);
        state.indeterminate = false;
        renderProgress();
        return controller;
      },
      setIndeterminate: function (indeterminate) {
        state.indeterminate = !!indeterminate;
        renderProgress();
        return controller;
      },
      setLabel: function (labelZh, labelEn) {
        var next = defaultBilingualLabel(labelZh, labelEn);
        labels.zh = next.zh;
        labels.en = next.en;
        renderLabels();
        renderAria();
        return controller;
      },
      mount: function (target, method) {
        if (!target || !target.appendChild) return controller;
        if (method === 'prepend' && target.firstChild) target.insertBefore(rootEl, target.firstChild);
        else if (method === 'before' && target.parentNode) target.parentNode.insertBefore(rootEl, target);
        else if (method === 'after' && target.parentNode) target.parentNode.insertBefore(rootEl, target.nextSibling);
        else target.appendChild(rootEl);
        return controller;
      },
      destroy: function () {
        if (controller.__unbindSource) controller.__unbindSource();
        if (rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      }
    };

    renderLabels();
    renderProgress();
    return controller;
  }

  function cleanupDisconnectedBindings() {
    activeBindings.forEach(function (binding) {
      if (!binding.fill || !binding.fill.isConnected || !binding.controller || !binding.controller.el || !binding.controller.el.isConnected) {
        binding.disconnect();
      }
    });
  }

  function scheduleCleanupSweep() {
    if (!hasDocument() || document[CLEANUP_TIMER_KEY]) return;
    document[CLEANUP_TIMER_KEY] = root.setTimeout(function () {
      document[CLEANUP_TIMER_KEY] = 0;
      cleanupDisconnectedBindings();
    }, 240);
  }

  function bindSourceProgress(fill, controller) {
    if (!fill || !controller) return;
    if (controller.__sourceFill === fill) {
      if (controller.__syncFromSource) controller.__syncFromSource();
      return;
    }
    if (controller.__unbindSource) controller.__unbindSource();

    var sync = function () {
      var progress = parseProgressFromFill(fill);
      if (progress == null) controller.setIndeterminate(true);
      else controller.setProgress(progress);
    };

    var observer = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(sync);
      observer.observe(fill, { attributes: true, attributeFilter: ['style'] });
    }

    var binding = {
      fill: fill,
      controller: controller,
      disconnect: function () {
        if (observer) observer.disconnect();
        activeBindings.delete(binding);
        if (controller.__sourceFill === fill) controller.__sourceFill = null;
      }
    };

    activeBindings.add(binding);
    controller.__sourceFill = fill;
    controller.__syncFromSource = sync;
    controller.__unbindSource = function () {
      binding.disconnect();
    };
    sync();
  }

  function ensureBootEnhancement() {
    if (!hasDocument()) return null;
    var boot = document.getElementById('boot');
    if (!boot) return null;

    var bar = boot.querySelector('.bar');
    if (!bar) return null;

    var hook = boot.querySelector('.fishloader-hook--boot');
    if (hook && hook.__fishloaderController) {
      var fillExisting = bar.querySelector('i');
      if (fillExisting) bindSourceProgress(fillExisting, hook.__fishloaderController);
      return hook.__fishloaderController;
    }

    var controller = createFishProgressWidget({
      compact: true,
      labelZh: '开塘预载',
      labelEn: 'Boot Stream',
      indeterminate: true,
      variant: 'overlay',
      kicker: 'SPRING WATER BOOT'
    });
    if (!controller) return null;

    hook = createEl('div', 'fishloader-hook fishloader-hook--boot');
    hook.__fishloaderController = controller;
    hook.appendChild(controller.el);
    bar.parentNode.insertBefore(hook, bar);

    var fill = bar.querySelector('i');
    if (fill) bindSourceProgress(fill, controller);
    return controller;
  }

  function ensureCurtainBarEnhanced(bar) {
    if (!bar || !bar.parentNode) return null;
    var cn = bar.parentNode;
    if (cn.__fishloaderCurtainController) {
      var knownFill = bar.querySelector('i');
      if (knownFill) bindSourceProgress(knownFill, cn.__fishloaderCurtainController);
      return cn.__fishloaderCurtainController;
    }

    var controller = createFishProgressWidget({
      compact: true,
      labelZh: '钓场预热中',
      labelEn: 'Spot Warmup',
      indeterminate: true,
      variant: 'overlay',
      kicker: 'WATER CURTAIN'
    });
    if (!controller) return null;

    var hook = createEl('div', 'fishloader-hook fishloader-hook--curtain');
    hook.__fishloaderController = controller;
    hook.appendChild(controller.el);
    bar.parentNode.insertBefore(hook, bar);
    cn.__fishloaderCurtainController = controller;

    var fill = bar.querySelector('i');
    if (fill) bindSourceProgress(fill, controller);
    return controller;
  }

  function ensureCurtainEnhancement() {
    if (!hasDocument()) return null;
    var curtain = document.getElementById('curtain');
    if (!curtain) return null;
    if (!curtain.__fishloaderObserver && typeof MutationObserver !== 'undefined') {
      curtain.__fishloaderObserver = new MutationObserver(function () {
        ensureCurtainEnhancement();
        scheduleCleanupSweep();
      });
      curtain.__fishloaderObserver.observe(curtain, { childList: true, subtree: true });
    }

    var bars = curtain.querySelectorAll('.curtain-bar');
    if (!bars.length) return null;
    var last = null;
    bars.forEach(function (bar) {
      last = ensureCurtainBarEnhanced(bar) || last;
    });
    return last;
  }

  function ensureCookPrepEnhancement() {
    if (!hasDocument()) return null;
    var prep = document.getElementById('cook-prep');
    if (!prep) return null;
    if (prep.__fishloaderController) return prep.__fishloaderController;

    prep.classList.add('fishloader-cook-host');
    prep.style.pointerEvents = 'none';
    prep.style.color = 'transparent';
    prep.innerHTML = '';

    var shell = createEl('div', 'fishloader-cook-shell');
    var controller = createFishProgressWidget({
      compact: false,
      labelZh: '正在备料…',
      labelEn: 'Kitchen Mise en Place',
      indeterminate: true,
      variant: 'cook',
      kicker: 'RIVER KITCHEN'
    });
    if (!controller) return null;

    shell.appendChild(controller.el);
    prep.appendChild(shell);
    prep.__fishloaderController = controller;
    return controller;
  }

  function installBodyObserver() {
    if (!hasDocument() || !document.body || document[BODY_OBSERVER_KEY] || typeof MutationObserver === 'undefined') return;
    document[BODY_OBSERVER_KEY] = new MutationObserver(function () {
      ensureBootEnhancement();
      ensureCurtainEnhancement();
      ensureCookPrepEnhancement();
      scheduleCleanupSweep();
    });
    document[BODY_OBSERVER_KEY].observe(document.body, { childList: true, subtree: true });
  }

  function initJumpingFishLoaders() {
    if (!hasDocument()) return null;
    ensureStyles();
    installBodyObserver();
    ensureBootEnhancement();
    ensureCurtainEnhancement();
    ensureCookPrepEnhancement();
    cleanupDisconnectedBindings();
    return api;
  }

  function showFishLoadingToast(options) {
    if (!hasDocument()) return null;
    ensureStyles();

    var opts = options || {};
    var overlay = createEl('div', 'fishloader-toast');
    var panel = createEl('div', 'fishloader-toast-panel');
    var controller = createFishProgressWidget({
      compact: !!opts.compact,
      labelZh: opts.labelZh || '正在摇醒水面…',
      labelEn: opts.labelEn || 'Calling fish to the surface',
      indeterminate: opts.indeterminate !== false,
      progress: opts.progress,
      variant: opts.variant || 'card',
      kicker: opts.kicker || 'WATER MESSAGE'
    });
    if (!controller) return null;

    overlay.appendChild(panel);
    panel.appendChild(controller.el);
    document.body.appendChild(overlay);
    activeToasts.add(overlay);
    onceFrame(function () {
      overlay.classList.add('is-visible');
    });

    var closed = false;
    var toastApi = {
      el: overlay,
      widget: controller.el,
      setProgress: function (progress) {
        controller.setProgress(progress);
        return toastApi;
      },
      setIndeterminate: function (indeterminate) {
        controller.setIndeterminate(indeterminate);
        return toastApi;
      },
      setLabel: function (labelZh, labelEn) {
        controller.setLabel(labelZh, labelEn);
        return toastApi;
      },
      close: function () {
        if (closed) return;
        closed = true;
        overlay.classList.remove('is-visible');
        root.setTimeout(function () {
          activeToasts.delete(overlay);
          if (controller) controller.destroy();
          if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        }, 280);
      }
    };
    return toastApi;
  }

  async function wrapAsyncWithFishLoader(taskOrPromise, options) {
    var opts = options || {};
    var loader = opts.loader || showFishLoadingToast(opts);
    var startedAt = Date.now();
    try {
      if (typeof taskOrPromise === 'function') return await taskOrPromise(loader);
      return await taskOrPromise;
    } finally {
      var minVisibleMs = clamp(toNumber(opts.minVisibleMs, 420), 0, 8000);
      var remaining = Math.max(0, minVisibleMs - (Date.now() - startedAt));
      if (remaining) await delay(remaining);
      if (loader) loader.close();
    }
  }

  function scheduleAutoInit() {
    if (!hasDocument() || root[AUTO_INIT_KEY]) return;
    root[AUTO_INIT_KEY] = true;
    var run = function () {
      try {
        initJumpingFishLoaders();
      } catch (_) {
        /* keep the host app alive even if the add-on misses an anchor */
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
    else run();
  }

  var api = {
    initJumpingFishLoaders: initJumpingFishLoaders,
    createFishProgressWidget: createFishProgressWidget,
    showFishLoadingToast: showFishLoadingToast,
    wrapAsyncWithFishLoader: wrapAsyncWithFishLoader
  };

  root.FishLoaderSlimshi = Object.assign(root.FishLoaderSlimshi || {}, api);
  if (!root.initJumpingFishLoaders) root.initJumpingFishLoaders = initJumpingFishLoaders;
  if (!root.createFishProgressWidget) root.createFishProgressWidget = createFishProgressWidget;
  if (!root.showFishLoadingToast) root.showFishLoadingToast = showFishLoadingToast;
  if (!root.wrapAsyncWithFishLoader) root.wrapAsyncWithFishLoader = wrapAsyncWithFishLoader;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  scheduleAutoInit();
})(typeof globalThis !== 'undefined' ? globalThis : this);
