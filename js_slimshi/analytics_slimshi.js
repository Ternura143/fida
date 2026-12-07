import { bus } from './core_slimshi.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '']);
const SDK_SRC = '/_vercel/insights/script.js';
const SDK_NAME = '@vercel/analytics';
const SDK_VERSION = '1.5.0';
const INIT_KEY = '__fidaVaInitSlimshi';

function initQueue() {
  if (typeof window === 'undefined') return null;
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  return window.va;
}

function isOnlineHost() {
  if (typeof location === 'undefined') return false;
  return location.protocol.startsWith('http') && !LOCAL_HOSTS.has(location.hostname);
}

function injectScript() {
  if (typeof document === 'undefined' || !isOnlineHost()) return;
  if (document.querySelector(`script[src="${SDK_SRC}"][data-sdkn="${SDK_NAME}"]`)) return;
  const head = document.head;
  if (!head) return;
  const s = document.createElement('script');
  s.defer = true;
  s.src = SDK_SRC;
  s.dataset.sdkn = SDK_NAME;
  s.dataset.sdkv = SDK_VERSION;
  s.onerror = () => {};
  head.appendChild(s);
}

function slug(value, fallback = 'unknown') {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  if (!text) return fallback;
  const out = text.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return out || fallback;
}

function round(value, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  const factor = 10 ** digits;
  return Math.round(n * factor) / factor;
}

function cleanValue(value) {
  if (value == null) return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.slice(0, 120);
  return String(value).slice(0, 120);
}

function cleanData(data) {
  const out = {};
  for (const [key, value] of Object.entries(data || {})) {
    const cleaned = cleanValue(value);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

function pageview(path) {
  initQueue();
  try {
    window.va?.('pageview', { path });
  } catch (_) {}
}

function event(name, data) {
  initQueue();
  try {
    window.va?.('event', { name, data: cleanData(data) });
  } catch (_) {}
}

function buildSpotRoute(game, payload = {}) {
  const spotId = slug(payload.spot && payload.spot.id ? payload.spot.id : game && game.spotDef ? game.spotDef.id : '');
  const modeId = slug(payload.mode || (game && game.modeId) || '');
  return `/spot/${spotId}/${modeId}`;
}

function baseContext(game, extra = {}) {
  return cleanData({
    route: buildSpotRoute(game),
    spot: game && game.spotDef ? slug(game.spotDef.id) : undefined,
    mode: game ? slug(game.modeId) : undefined,
    time: game && game.timeName ? slug(game.timeName) : undefined,
    weather: game && game.weatherName ? slug(game.weatherName) : undefined,
    ...extra
  });
}

function createTracker(game) {
  const state = {
    lastSpotRoute: '',
    lastZoneId: '',
    lastStationId: '',
    lastNeighborZoneId: '',
    lastEventAt: new Map()
  };

  const canSend = (key, minIntervalMs) => {
    const now = Date.now();
    const last = state.lastEventAt.get(key) || 0;
    if (now - last < minIntervalMs) return false;
    state.lastEventAt.set(key, now);
    return true;
  };

  return {
    spotLoaded(payload = {}) {
      const route = buildSpotRoute(game, payload);
      if (!route || route === state.lastSpotRoute) return;
      state.lastSpotRoute = route;
      state.lastZoneId = '';
      state.lastStationId = '';
      state.lastNeighborZoneId = '';
      pageview(route);
      event('spot_enter', baseContext(game, {
        route,
        spot: slug(payload.spot && payload.spot.id ? payload.spot.id : game && game.spotDef ? game.spotDef.id : ''),
        mode: slug(payload.mode || (game && game.modeId) || '')
      }));
    },

    seaZone(info = {}) {
      const zoneId = slug(info.id);
      if (!zoneId || zoneId === state.lastZoneId || !canSend(`sea-zone:${zoneId}`, 900)) return;
      state.lastZoneId = zoneId;
      event('sea_zone_enter', baseContext(game, {
        zone: zoneId,
        depthMin: round(info.depthRange && info.depthRange[0], 1),
        depthMax: round(info.depthRange && info.depthRange[1], 1)
      }));
    },

    seaStation(info = {}) {
      const stationId = slug(info.id);
      if (!stationId || stationId === state.lastStationId || !canSend(`sea-station:${stationId}`, 900)) return;
      state.lastStationId = stationId;
      event('sea_station_enter', baseContext(game, { station: stationId }));
    },

    neighborZone(zoneId) {
      const zone = slug(zoneId);
      if (!zone || zone === state.lastNeighborZoneId || !canSend(`neighbor-zone:${zone}`, 900)) return;
      state.lastNeighborZoneId = zone;
      event('neighbor_zone_enter', baseContext(game, { zone }));
    },

    hooked(payload = {}) {
      const c = payload.c;
      if (!c || c.kind !== 'fish' || !canSend(`hooked:${c.id || 'fish'}`, 350)) return;
      event('fish_hooked', baseContext(game, {
        species: slug(c.id),
        quality: round(payload.quality, 2),
        lengthCm: round(c.lengthCm, 0),
        weightKg: round(c.weightKg, 2)
      }));
    },

    landed(c) {
      if (!c || c.kind !== 'fish' || !canSend(`landed:${c.id || 'fish'}`, 700)) return;
      event('fish_landed', baseContext(game, {
        species: slug(c.id),
        quality: round(c.q, 2),
        lengthCm: round(c.lengthCm, 0),
        weightKg: round(c.weightKg, 2),
        stolen: !!c.stolen
      }));
    },

    raidCaught() {
      if (!canSend('raid-caught', 1500)) return;
      event('raid_caught', baseContext(game));
    },

    tourneyStart(tourney) {
      const id = slug(tourney && tourney.id);
      if (!id || !canSend(`tourney:${id}`, 1500)) return;
      event('tourney_start', baseContext(game, {
        tourney: id,
        targetSpot: slug(tourney && tourney.spot),
        targetMode: slug(tourney && tourney.modes && tourney.modes[0]),
        rule: slug(tourney && tourney.rule),
        minutes: round(tourney && tourney.minutes, 0),
        fee: round(tourney && tourney.fee, 0)
      }));
    }
  };
}

function patchTourTracker(game, tracker) {
  const meta = game && game.ui && game.ui.meta;
  if (!meta || typeof meta.startTour !== 'function' || meta.startTour.__vaSlimshiPatched) return;
  const original = meta.startTour.bind(meta);
  const wrapped = function (tourney, ...rest) {
    tracker.tourneyStart(tourney);
    return original(tourney, ...rest);
  };
  wrapped.__vaSlimshiPatched = true;
  meta.startTour = wrapped;
}

export function initVercelAnalytics(game) {
  if (typeof window === 'undefined' || window[INIT_KEY]) return window[INIT_KEY] || (() => {});
  initQueue();
  injectScript();

  const tracker = createTracker(game);
  const off = [
    bus.on('spot-loaded', (payload) => tracker.spotLoaded(payload)),
    bus.on('sea-zone', (info) => tracker.seaZone(info)),
    bus.on('sea-station', (info) => tracker.seaStation(info)),
    bus.on('neighbor-zone', (zoneId) => tracker.neighborZone(zoneId)),
    bus.on('hooked', (payload) => tracker.hooked(payload)),
    bus.on('landed', (c) => tracker.landed(c)),
    bus.on('raid-caught', () => tracker.raidCaught())
  ];

  patchTourTracker(game, tracker);

  const cleanup = () => {
    for (const stop of off) {
      try { stop && stop(); } catch (_) {}
    }
    if (window[INIT_KEY] === cleanup) window[INIT_KEY] = null;
  };

  window[INIT_KEY] = cleanup;
  return cleanup;
}
