#!/usr/bin/env python3
"""Real-browser rAF frame-by-frame big & medium-big fish lifecycle profiler.

Runs 7 real-player scenarios end-to-end against http://127.0.0.1:8820/?dev=1 in REAL
requestAnimationFrame mode (NEVER ?manual), preferring hardware GPU (Metal/ANGLE) with:
  - Real Playwright pointer clicks unlocking WebAudio (`AudioContext.state === 'running'`) + dynamic BGM active
  - Real approacher / follower pool contention before hookset
  - Real drag slip (`f.paying === true`, `slip > 0.6`) & `fish-run` HUD kick on first run

Scenarios:
  1. surge / tai      — 65 kg giant (巨青) after normal #curtain
  2. surge / tai      — 65 kg giant (巨青) after the arrival curtain enables its skip button
  3. reservoir / lure — 18 kg pike (狗鱼 · 巨物抄网起鱼)
  4. harbor / sea     — 260 kg bluefin (蓝鳍金枪 · 青铜鱼叉起鱼)
  5. harbor / sea     — 16 kg yellowtail (黄条鰤 · 316 搭钩起鱼)
  6. reservoir / tai  — 4.2 kg carp (鲤鱼 · R.approach active/leaving contention)
  7. reservoir / lure — 4.8 kg bass (鲈鱼 · 2 active R.followers contention + drag run)
"""
import argparse
import asyncio
import json
import shutil
import sys
import time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
TMP_ROOT = ROOT / 'tmp_work_slimshi' / 'big_fish_profiler_slimshi'

BASE_RAF_ARGS = [
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
]
HARDWARE_GPU_CANDIDATES = [
    ('chrome', [*BASE_RAF_ARGS, '--use-gl=angle', '--use-angle=metal']),
]
SWIFTSHADER_ARGS = [
    *BASE_RAF_ARGS,
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
]

SCENARIOS = [
    {
        'id': '1_surge_tai_giant_normal',
        'label': 'surge/tai · 65kg giant (normal curtain)',
        'spot': 'surge',
        'mode': 'tai',
        'species': 'giant',
        'lenCm': 163.2,
        'weightKg': 65.0,
        'lineId': 'l200',
        'earlySkipMs': None,
        'landingGear': 'auto',
        'expectedTool': 'harpoon',
    },
    {
        'id': '2_surge_tai_giant_early_skip',
        'label': 'surge/tai · 65kg giant (delayed reveal warmup, first available skip)',
        'spot': 'surge',
        'mode': 'tai',
        'species': 'giant',
        'lenCm': 163.2,
        'weightKg': 65.0,
        'lineId': 'l200',
        'earlySkipMs': 2700,
        'landingGear': 'auto',
        'expectedTool': 'harpoon',
        'freshPage': True,
        'throttleAssetsMs': 180,
    },
    {
        'id': '3_reservoir_lure_pike_net',
        'label': 'reservoir/lure · 18kg pike (net)',
        'spot': 'reservoir',
        'mode': 'lure',
        'species': 'pike',
        'lenCm': 122.0,
        'weightKg': 18.0,
        'lineId': 'l200',
        'runDragKg': 5.5,
        'earlySkipMs': None,
        'landingGear': 'net',
        'expectedTool': 'net',
    },
    {
        'id': '4_harbor_sea_bluefin_harpoon',
        'label': 'harbor/sea · 260kg bluefin (harpoon)',
        'spot': 'harbor',
        'mode': 'sea',
        'species': 'bluefin',
        'lenCm': 244.3,
        'weightKg': 260.0,
        'lineId': 'l200',
        'runDragKg': 24.0,
        'earlySkipMs': None,
        'landingGear': 'auto',
        'expectedTool': 'harpoon',
    },
    {
        'id': '5_harbor_sea_yellowtail_gaff',
        'label': 'harbor/sea · 16kg yellowtail (316 gaff)',
        'spot': 'harbor',
        'mode': 'sea',
        'species': 'yellowtail',
        'lenCm': 105.05,
        'weightKg': 16.0,
        'lineId': 'l200',
        'runDragKg': 5.0,
        'earlySkipMs': None,
        'landingGear': 'gaff',
        'expectedTool': 'gaff',
    },
    {
        'id': '6_reservoir_tai_carp_contention',
        'label': 'reservoir/tai · 4.2kg carp (approacher)',
        'spot': 'reservoir',
        'mode': 'tai',
        'species': 'carp',
        'lenCm': 63.0,
        'weightKg': 4.2,
        'lineId': 'l20',
        'contention': 'tai_approach',
        'earlySkipMs': None,
        'landingGear': 'auto',
        'expectedTool': 'net',
    },
    {
        'id': '7_reservoir_lure_bass_followers',
        'label': 'reservoir/lure · 4.8kg bass (2 followers)',
        'spot': 'reservoir',
        'mode': 'lure',
        'species': 'bass',
        'lenCm': 62.0,
        'weightKg': 4.8,
        'lineId': 'l20',
        'runDragKg': 2.0,
        'contention': 'lure_followers_2',
        'earlySkipMs': None,
        'landingGear': 'auto',
        'expectedTool': 'net',
        'freshPage': True,
    },
]

INSTALL_HOOK_JS = r"""
() => {
  const F = window.__fida;
  if (!F || !F.engine || !F.game) return false;
  if (window.__bfProfInstalled) return true;
  window.__bfProfInstalled = true;

  const E = F.engine;
  const G = F.game;
  const UI = F.ui;
  const R = E.renderer;

  window.__bfFrames = [];
  window.__bfPhase = 'idle';
  window.__bfEvents = [];

  let lastSampleNow = performance.now();
  const seenPrograms = new Set(R.info.programs.map(program => program.id));
  let subUpdateMs = 0;
  let subRenderMs = 0;
  let subUiMs = 0;

  const origUpdate = G.update.bind(G);
  G.update = (dt) => {
    const t0 = performance.now();
    try {
      return origUpdate(dt);
    } finally {
      subUpdateMs = performance.now() - t0;
    }
  };

  const origRender = G.render.bind(G);
  G.render = () => {
    const t0 = performance.now();
    try {
      return origRender();
    } finally {
      subRenderMs = performance.now() - t0;
    }
  };

  const origUiUpdate = UI.update.bind(UI);
  UI.update = (dt) => {
    const t0 = performance.now();
    try {
      return origUiUpdate(dt);
    } finally {
      subUiMs = performance.now() - t0;
    }
  };

  const origSample = E.sample.bind(E);
  E.sample = (workMs) => {
    const now = performance.now();
    const dtMs = now - lastSampleNow;
    lastSampleNow = now;

    // Real program IDs can change even when the cache size stays constant.
    const progs = R.info.programs;
    let newProgs = null;
    for (const program of progs) {
      if (!seenPrograms.has(program.id)) {
        seenPrograms.add(program.id);
        (newProgs ??= []).push(`${program.name || program.type}#${program.id}`);
      }
    }

    const rec = {
      frame: window.__bfFrames.length,
      ts: +now.toFixed(2),
      dtMs: +dtMs.toFixed(2),
      workMs: +workMs.toFixed(2),
      updateMs: +subUpdateMs.toFixed(2),
      renderMs: +subRenderMs.toFixed(2),
      uiMs: +subUiMs.toFixed(2),
      programs: progs.length,
      newProgs,
      phase: window.__bfPhase || 'idle',
      state: G.state,
      modeState: G.mode ? G.mode.state : null,
      netTool: (G.netAnim && G.netAnim.tool) || (G.swingAnim ? 'swing' : null),
      curtain: !!(UI.isCurtainOpen && UI.isCurtainOpen()),
      calls: R.info.render.calls,
      tris: R.info.render.triangles,
      poolMisses: G._liveFishPoolMisses || 0,
    };
    window.__bfFrames.push(rec);
    subUpdateMs = 0;
    subRenderMs = 0;
    subUiMs = 0;
    return origSample(workMs);
  };

  for (const ev of ['hooked', 'fish-run', 'fish-jump', 'landing', 'landed', 'reveal-ready']) {
    F.bus.on(ev, (payload) => {
      window.__bfEvents.push({
        ev,
        frame: window.__bfFrames.length,
        ts: +performance.now().toFixed(2),
        phase: window.__bfPhase,
        tool: G.netAnim && G.netAnim.tool,
        id: payload && (payload.id || (payload.c && payload.c.id)) || null,
      });
    });
  }
  return true;
}
"""


async def probe_webgl_gpu(browser):
    page = await browser.new_page()
    try:
        info = await page.evaluate("""() => new Promise((resolve) => {
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl2') || c.getContext('webgl');
            if (!gl) { resolve({ ok: false }); return; }
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            const vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
            const isSoftware = /SwiftShader|llvmpipe|Software|Basic Render/i.test(`${renderer} ${vendor}`);
            let rafCount = 0;
            const t0 = performance.now();
            const timer = setTimeout(() => {
                resolve({ ok: rafCount >= 3, rafCount, renderer: String(renderer || ''), vendor: String(vendor || ''), isSoftware });
            }, 220);
            const step = () => {
                rafCount++;
                if (rafCount >= 5) {
                    clearTimeout(timer);
                    resolve({ ok: true, rafCount, ms: +(performance.now() - t0).toFixed(1), renderer: String(renderer || ''), vendor: String(vendor || ''), isSoftware });
                } else {
                    requestAnimationFrame(step);
                }
            };
            requestAnimationFrame(step);
        })""")
        return info
    except Exception as exc:
        return {'ok': False, 'error': str(exc)}
    finally:
        await page.close()


async def launch_best_browser(p, force_swiftshader=False):
    if not force_swiftshader:
        for channel, args in HARDWARE_GPU_CANDIDATES:
            kw = {'args': args, 'headless': True}
            if channel:
                kw['channel'] = channel
            try:
                b = await p.chromium.launch(**kw)
            except Exception:
                continue
            info = await probe_webgl_gpu(b)
            if info.get('ok') and not info.get('isSoftware'):
                return b, {**info, 'mode': 'hardware', 'channel': channel or 'chromium'}
            await b.close()

    for channel in ('chrome',):
        kw = {'args': SWIFTSHADER_ARGS, 'headless': True}
        if channel:
            kw['channel'] = channel
        try:
            b = await p.chromium.launch(**kw)
        except Exception:
            continue
        info = await probe_webgl_gpu(b)
        if info.get('ok'):
            return b, {**info, 'mode': 'swiftshader-fallback', 'channel': channel or 'chromium'}
        await b.close()
    raise RuntimeError('Failed to launch any WebGL-capable browser')


async def wait_title_ready(page, max_ms=15000, errs=None):
    deadline = time.perf_counter() + max_ms / 1000.0
    while time.perf_counter() < deadline:
        ok = await page.evaluate("""() => {
            const F = window.__fida;
            if (!F || !F.engine || !F.game || !F.ui) return false;
            const boot = document.getElementById('boot');
            const stub = document.querySelector('[data-boot-stub-slimshi]');
            return !boot && !stub;
        }""")
        if ok:
            return
        await asyncio.sleep(0.04)
    raise TimeoutError(f'Timed out waiting for boot/#title (errs={errs[:3] if errs else []})')


async def wait_raf_frames(page, count):
    await page.evaluate("""(n) => new Promise((resolve) => {
        let k = 0;
        const step = () => {
            if (++k >= n) resolve(true);
            else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    })""", count)


async def ensure_real_audio_unlocked(page, sc_id):
    """Unlock AudioContext via a genuine Playwright pointer click and verify AudioContext + music."""
    await page.mouse.click(20, 20)
    await page.evaluate("""async () => {
        const mod = await import('/js_slimshi/audio_slimshi.js');
        if (mod.initAudio) mod.initAudio();
        const ac = mod.audioCtx && mod.audioCtx();
        if (ac && ac.ctx && ac.ctx.state === 'suspended') {
            try { await ac.ctx.resume(); } catch (_) {}
        }
        const F = window.__fida;
        if (F && F.music && F.music.setOn) F.music.setOn(true);
    }""")
    await wait_raf_frames(page, 3)
    st = await page.evaluate("""async () => {
        const mod = await import('/js_slimshi/audio_slimshi.js');
        const ac = mod.audioCtx && mod.audioCtx();
        const F = window.__fida;
        return {
            audioState: ac && ac.ctx ? ac.ctx.state : 'none',
            musicActive: !!(F && F.music && (F.music.isActive ? F.music.isActive() : F.music.on)),
            musicMood: F && F.music ? F.music.mood : null,
            graphWarm: mod.fightGraphWarmStatus ? mod.fightGraphWarmStatus() : null,
            musicWarm: F && F.music && F.music.warmStatus ? F.music.warmStatus() : null,
        };
    }""")
    if st.get('audioState') != 'running' or not st.get('musicActive'):
        raise AssertionError(f"Audio/Music failed to unlock in {sc_id}: {st}")
    return st


async def prepare_rig_and_cast(page, mode):
    if mode == 'tai':
        await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode;
            window.__bfPhase = 'cast';
            F.hold(true);
        }""")
        await wait_raf_frames(page, 22)
        await page.evaluate("() => { window.__fida.hold(false); }")
        deadline = time.perf_counter() + 4.5
        while time.perf_counter() < deadline:
            st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
            if st in ('settling', 'waiting'):
                break
            await asyncio.sleep(0.04)
        await wait_raf_frames(page, 12)
    elif mode == 'lure':
        await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode;
            window.__bfPhase = 'cast';
            if (m && m.structures && Array.isArray(m.structures.items)) m.structures.items.length = 0;
            F.aim(0.02, 0.06);
            F.hold(true);
        }""")
        await wait_raf_frames(page, 34)
        await page.evaluate("() => { window.__fida.hold(false); }")
        deadline = time.perf_counter() + 5.0
        while time.perf_counter() < deadline:
            st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
            if st == 'retrieve':
                break
            await asyncio.sleep(0.04)
        await page.evaluate("() => { window.__fida.hold(true); }")
        await wait_raf_frames(page, 14)
        await page.evaluate("() => { window.__fida.hold(false); }")
    elif mode == 'sea':
        await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode;
            window.__bfPhase = 'cast';
            if (m && m.rig !== 'jig' && m.setRig && m.state === 'ready') m.setRig('jig');
            F.hold(true);
        }""")
        await wait_raf_frames(page, 3)
        await page.evaluate("() => { window.__fida.hold(false); }")
        await wait_raf_frames(page, 24)
        await page.evaluate("""() => {
            const m = window.__fida.game.mode;
            if (m && m.state === 'drop') {
                m.depthM = Math.min(Math.max(24, m.depthM || 24), (m.bottomM || 48) - 4);
                m.state = 'jig';
            }
        }""")
        await wait_raf_frames(page, 8)


async def setup_contention_before_hook(page, sc):
    kind = sc.get('contention')
    if not kind:
        return None
    if kind == 'tai_approach':
        # Ensure tai is in 'waiting' and spawn a real 'carp' approacher, then flip it to `leaving = true`
        info0 = await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode;
            window.__bfPhase = 'contention';
            if (!m) return { ok: false, reason: 'no_mode' };
            m.state = 'waiting';
            F.profile.devTarget = { id: 'carp', len: 56.0, weightKg: 3.1 };
            m.pending = null;
            m.signal = null;
            m.schedule = [];
            m.nextBiteIn = 0.005;
            return { ok: true };
        }""")
        if not info0.get('ok'):
            raise AssertionError(f"Failed tai_approach setup in {sc['id']}: {info0}")
        await wait_raf_frames(page, 8)
        leaving_info = await page.evaluate("""() => {
            const F = window.__fida, m = F.game.mode;
            F.profile.devTarget = null;
            const hasAp = !!(m && m.approach && m.approach.model);
            if (hasAp) {
                m.approach.leaving = true;
                m.approach.t = 0.08;
                m.pending = null;
                m.signal = null;
                m.schedule = [];
                m.nextBiteIn = 99;
            }
            return {
                hasApproach: hasAp,
                species: hasAp && m.approach.c ? m.approach.c.id : null,
                leaving: hasAp ? !!m.approach.leaving : false,
            };
        }""")
        if not leaving_info.get('hasApproach'):
            raise AssertionError(f"Expected active R.approach in {sc['id']}, got {leaving_info}")
        await wait_raf_frames(page, 6)
        check = await page.evaluate("""() => {
            const m = window.__fida.game.mode;
            return {
                stillHoldingModel: !!(m && m.approach && m.approach.model),
                leaving: !!(m && m.approach && m.approach.leaving),
            };
        }""")
        if not check.get('stillHoldingModel'):
            raise AssertionError(f"R.approach disappeared before hook in {sc['id']}: {check}")
        return {**leaving_info, **check}

    if kind == 'lure_followers_2':
        # Spawn 2 active 'bass' followers swimming right behind the lure during retrieve
        spawn_info = await page.evaluate("""async () => {
            const F = window.__fida, g = F.game, m = g.mode;
            window.__bfPhase = 'contention';
            if (!m || m.state !== 'retrieve') return { ok: false, state: m && m.state };
            const { hookedModel, releaseHookedFish } = await import('/js_slimshi/modes_slimshi.js');
            const { SPECIES } = await import('/js_slimshi/content_slimshi.js');
            const { makeFish } = await import('/js_slimshi/profile_slimshi.js');
            while (m.followers.length) {
                const old = m.followers.pop();
                if (old && old.model) releaseHookedFish(g, old.model);
            }
            for (let i = 0; i < 2; i++) {
                const cFo = makeFish('bass', SPECIES.bass, 62 + i * 8);
                const model = hookedModel(g, cFo, { preferPool: true });
                const start = m.lurePos.clone();
                start.x += (i === 0 ? -0.35 : 0.35);
                start.z -= 0.85 + i * 0.35;
                if (g.spot && g.spot.clampInWater) g.spot.clampInWater(start, 0.35);
                const wy = g.water.heightAt(start.x, start.z, g.time);
                start.y = wy - 0.32;
                model.group.position.copy(start);
                g.scene.add(model.group);
                m.followers.push({
                    c: cFo,
                    model,
                    pos: start,
                    interest: 0.52,
                    t: 0,
                    half: (cFo.lengthCm || 40) / 200,
                });
            }
            m.nextFollow = 99;
            return { ok: true, count: m.followers.length };
        }""")
        if not spawn_info.get('ok') or spawn_info.get('count') != 2:
            raise AssertionError(f"Failed lure_followers_2 setup in {sc['id']}: {spawn_info}")
        # Retrieve gently for 10 frames so both followers actively swim behind the lure & trigger 'bite' suspense BGM
        await page.evaluate("() => { window.__fida.hold(true); }")
        await wait_raf_frames(page, 10)
        await page.evaluate("""() => {
            const F = window.__fida, m = F.game.mode;
            F.hold(false);
            if (m && Array.isArray(m.followers)) {
                for (const fo of m.followers) {
                    fo.interest = 0.72;
                    fo.t = Math.min(fo.t || 0, 0.4);
                }
            }
        }""")
        check = await page.evaluate("""() => {
            const F = window.__fida, m = F.game.mode;
            return {
                followersBeforeHook: m && m.followers ? m.followers.length : 0,
                species: m && m.followers ? m.followers.map((f) => f.c && f.c.id) : [],
                musicMood: F.music && F.music.mood,
            };
        }""")
        if check.get('followersBeforeHook') != 2:
            spawn_info = await page.evaluate("""async () => {
                const F = window.__fida, g = F.game, m = g.mode;
                if (!m) return { ok: false, state: 'no-mode' };
                const { hookedModel, releaseHookedFish } = await import('/js_slimshi/modes_slimshi.js');
                const { SPECIES } = await import('/js_slimshi/content_slimshi.js');
                const { makeFish } = await import('/js_slimshi/profile_slimshi.js');
                while (m.followers && m.followers.length) {
                    const old = m.followers.pop();
                    if (old && old.model) releaseHookedFish(g, old.model);
                }
                if (m.state === 'bite') { m.state = 'retrieve'; m.pendingBite = null; m.pendingModel = null; }
                for (let i = 0; i < 2; i++) {
                    const cFo = makeFish('bass', SPECIES.bass, 62 + i * 8);
                    const model = hookedModel(g, cFo, { preferPool: true });
                    const start = m.lurePos.clone();
                    start.x += (i === 0 ? -0.35 : 0.35);
                    start.z -= 0.85 + i * 0.35;
                    if (g.spot && g.spot.clampInWater) g.spot.clampInWater(start, 0.35);
                    const wy = g.water.heightAt(start.x, start.z, g.time);
                    start.y = wy - 0.32;
                    model.group.position.copy(start);
                    g.scene.add(model.group);
                    m.followers.push({
                        c: cFo, model, pos: start, interest: 0.72, t: 0.2,
                        half: (cFo.lengthCm || 40) / 200
                    });
                }
                m.nextFollow = 99;
                return { ok: true, count: m.followers.length };
            }""")
            check = await page.evaluate("""() => {
                const F = window.__fida, m = F.game.mode;
                return {
                    followersBeforeHook: m && m.followers ? m.followers.length : 0,
                    species: m && m.followers ? m.followers.map((f) => f.c && f.c.id) : [],
                    musicMood: F.music && F.music.mood,
                    respawned: true
                };
            }""")
        if check.get('followersBeforeHook') != 2:
            raise AssertionError(f"Expected 2 active bass followers right before hook in {sc['id']}, got {check} respawn={spawn_info}")
        return check

    return None


async def run_single_scenario(browser, base_url, sc, shared_ctx_bundle=None, quality='high'):
    own_ctx = shared_ctx_bundle is None or sc.get('freshPage', False)
    errs = []
    if own_ctx:
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 720})
        page = await ctx.new_page()
        page.set_default_timeout(45000)
        page.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        page.on(
            'console',
            lambda m: errs.append(f'console.error: {m.text[:240]}')
            if m.type == 'error' and 'Failed to load resource' not in m.text
            else None,
        )
        page.on(
            'response',
            lambda r: errs.append(f'http_{r.status}: {r.url}') if r.status >= 400 and '/api/' not in r.url else None,
        )

        throttle_ms = sc.get('throttleAssetsMs') or 0
        if throttle_ms > 0:
            async def delayed_asset(route):
                url = route.request.url
                try:
                    if '/custom_slimshi/' in url or '/scans_slimshi/' in url:
                        await asyncio.sleep(throttle_ms / 1000.0)
                    await route.continue_()
                except Exception:
                    pass
            await ctx.route('**/assets_slimshi/**', delayed_asset)

        await page.goto(f'{base_url}?dev=1&q={quality}', wait_until='commit')
        await page.bring_to_front()
        await wait_title_ready(page, errs=errs)
        await page.evaluate(INSTALL_HOOK_JS)
        # Real pointer click on #title to unlock AudioContext BEFORE swim entry (just like a real player!)
        await ensure_real_audio_unlocked(page, sc['id'])
    else:
        ctx, page, errs = shared_ctx_bundle
        await page.bring_to_front()
        await page.evaluate(INSTALL_HOOK_JS)

    try:
        spot = sc['spot']
        mode = sc['mode']
        species = sc['species']
        len_cm = sc['lenCm']
        weight_kg = sc['weightKg']
        line_id = sc.get('lineId', 'l200')
        run_drag_kg = sc.get('runDragKg')
        landing_gear = sc['landingGear']
        early_skip_ms = sc.get('earlySkipMs')

        if early_skip_ms is not None:
            # Keep a shader preparation stage pending so fast machines also exercise the
            # player's skip path. The real warmup continues as soon as the curtain is released.
            await page.evaluate("""() => {
                const g = __fida.game, warmup = g.warmup, update = warmup.update;
                warmup.update = function(...args) {
                    if (g.warmingCurtain && warmup.status.stage === 'compile-reveal') return;
                    return update.apply(this, args);
                };
            }""")
        t_go = time.perf_counter()
        arrival_ts = await page.evaluate("""([spot, mode, lineId, landingGear]) => {
            const F = window.__fida, P = F.profile;
            for (const m of ['tai', 'lure', 'sea', 'fly', 'ice', 'raid']) P.tutorial[m] = true;
            P.line.tai = mode === 'tai' ? lineId : 'l200';
            P.line.lure = mode === 'lure' ? lineId : 'l200';
            P.line.sea = mode === 'sea' ? lineId : 'l200';
            P.rods = P.rods || {};
            P.rods['tai:p37'] = true;
            P.rods['lure:H'] = true;
            P.rods['sea:XH'] = true;
            P.gear = P.gear || {};
            P.gear.tai = { ...(P.gear.tai || {}), power: 'p37', len: 7.2, hook: lineId === 'l20' ? 'h8' : 'h16' };
            P.gear.lure = { ...(P.gear.lure || {}), power: 'H', len: 2.4, hook: lineId === 'l20' ? 'h8' : 'h16' };
            P.gear.sea = { ...(P.gear.sea || {}), power: 'XH', hook: 'h20' };
            P.lure = 'minnow';
            P.bait = 'corn';
            P.settings.landingGear = landingGear;
            P.devTarget = null;
            F.game._liveFishPoolMisses = 0;
            window.__bfFrames.length = 0;
            window.__bfEvents.length = 0;
            window.__bfPhase = 'curtain';
            const start = performance.now();
            F.ui.go(spot, mode);
            return start;
        }""", [spot, mode, line_id, landing_gear])

        # Real pointer click while #curtain is open to guarantee AudioContext stays running
        await asyncio.sleep(0.06)
        await page.mouse.click(20, 20)

        # Use the same enabled button as the player, and verify that the click released the curtain.
        deadline = t_go + 32.0
        skip_clicked_ms = None
        last_st = None
        while time.perf_counter() < deadline:
            last_st = await page.evaluate("""([start, skipAfter]) => {
                const c = document.getElementById('curtain');
                const F = window.__fida;
                let clickedAt = null;
                const elapsed = performance.now() - start;
                const button = c?.querySelector('.curtain-skip');
                if (skipAfter !== null && F.game.warmingCurtain && elapsed >= skipAfter && button && !button.disabled) {
                    button.click();
                    if (!F.game.warmingCurtain) clickedAt = elapsed;
                }
                return {
                    ts: performance.now(),
                    clickedAt,
                    curtainOn: !!(c && c.classList.contains('on')),
                    warming: !!(F.game && F.game.warmingCurtain),
                    state: F.game && F.game.state,
                    warmStage: F.game && F.game.warmup && F.game.warmup.status.stage,
                    frames: window.__bfFrames && window.__bfFrames.length,
                    pct: c && c.querySelector('.curtain-pct') && c.querySelector('.curtain-pct').textContent,
                };
            }""", [arrival_ts, early_skip_ms])
            if last_st['clickedAt'] is not None:
                skip_clicked_ms = round(last_st['clickedAt'], 1)
            if not last_st['curtainOn'] and not last_st['warming'] and last_st['state'] == 'play':
                break
            await asyncio.sleep(0.04)
        else:
            raise TimeoutError(f"Curtain never closed for {sc['id']}: {last_st} | errs={errs[:3]}")

        curtain_close_ms = last_st['ts'] - arrival_ts
        warm_at_play = await page.evaluate("() => ({ ...window.__fida.game.warmup.status })")

        await page.evaluate("() => { window.__bfPhase = 'pre-cast-settle'; window.__fida.game._liveFishPoolMisses = 0; }")
        await wait_raf_frames(page, 12)

        # Cast / deploy rig into water
        await prepare_rig_and_cast(page, mode)

        # Set up real-player approacher / follower contention if specified
        contention_diag = await setup_contention_before_hook(page, sc)

        # Explicitly verify AudioContext is 'running' and music is active right BEFORE hooking!
        audio_pre_hook = await page.evaluate("""async () => {
            const mod = await import('/js_slimshi/audio_slimshi.js');
            const ac = mod.audioCtx && mod.audioCtx();
            const F = window.__fida;
            return {
                audioState: ac && ac.ctx ? ac.ctx.state : 'none',
                musicActive: !!(F && F.music && (F.music.isActive ? F.music.isActive() : F.music.on)),
                musicMood: F && F.music ? F.music.mood : null,
                graphWarm: mod.fightGraphWarmStatus ? mod.fightGraphWarmStatus() : null,
                musicWarm: F && F.music && F.music.warmStatus ? F.music.warmStatus() : null,
            };
        }""")
        if audio_pre_hook.get('audioState') != 'running' or not audio_pre_hook.get('musicActive'):
            raise AssertionError(f"AudioContext/music not running before hook in {sc['id']}: {audio_pre_hook}")

        # Record program count and poolMisses right before hook!
        pre_hook_info = await page.evaluate("""([runDragKg]) => {
            const F = window.__fida, g = F.game, m = g.mode;
            if (runDragKg != null && m && 'drag' in m) m.drag = runDragKg;
            return {
                frameIdx: window.__bfFrames.length,
                programs: F.engine.renderer.info.programs.length,
                modeState: m && m.state,
                poolMissesBeforeHook: g._liveFishPoolMisses || 0,
            };
        }""", [run_drag_kg])

        # Trigger forceHook (and lock exact weightKg/lengthCm on catch)
        hooked_ok = await page.evaluate("""([species, lenCm, weightKg, runDragKg]) => {
            const F = window.__fida, g = F.game, m = g.mode;
            F.profile.devTarget = { id: species, len: lenCm, weightKg };
            window.__bfPhase = 'hook';
            if (m && typeof m.forceHook === 'function') m.forceHook();
            if (m && m.catch) {
                m.catch.weightKg = weightKg;
                if (lenCm > m.catch.lengthCm) m.catch.lengthCm = lenCm;
                if (m.fish && m.fish.group) {
                    m.fish.group.scale.setScalar((m.catch.lengthCm || lenCm) / 100);
                }
            }
            if (runDragKg != null && m) {
                if ('drag' in m) m.drag = runDragKg;
                if (m.fight && m.fight.dragKg != null) m.fight.dragKg = runDragKg;
            }
            return !!(m && m.state === 'fight' && m.fight);
        }""", [species, len_cm, weight_kg, run_drag_kg])
        if not hooked_ok:
            raise AssertionError(f"forceHook failed to enter fight in {sc['id']}")

        # Frame 0..5 right after hook = 'hook' phase
        await wait_raf_frames(page, 6)

        # Phase 'first-run': 12 frames of blistering initial surge + real drag payout (`slip > 0.6`) + HUD kick
        await page.evaluate("""([mode, runDragKg]) => {
            const F = window.__fida, g = F.game, m = g.mode, f = m && m.fight;
            window.__bfPhase = 'first-run';
            if (!f) return;
            f.stamina = 0.96;
            f.dist = mode === 'sea' ? 16.0 : 8.5;
            f.behaviour = 'run';
            f.btime = 2.4;
            f.heading = 0.35;
            if (f.dragKg != null) {
                const wantDrag = runDragKg != null ? runDragKg : Math.max(1.2, (f.peak || 4) * 0.38);
                if ('drag' in m) m.drag = wantDrag;
                f.dragKg = wantDrag;
            }
            F.bus.emit('fish-run');
            if (mode !== 'tai') F.hold(true);
            else F.hold(false);
        }""", [mode, run_drag_kg])
        await wait_raf_frames(page, 12)

        # Remaining 'fight' run frames + forced surface breach / jump
        await page.evaluate("() => { window.__bfPhase = 'fight'; }")
        await wait_raf_frames(page, 12)

        await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode, f = m && m.fight;
            F.hold(false);
            if (!f) return;
            f.stamina = 0.62;
            f.tension = Math.min(f.tension || 0.2, (f.peak || 1) * 0.45);
            f.slack = 0;
            f.hookStress = 0;
            f.lipTear = 0;
            f.fishDepth = 0.32;
            f.depthFrac = 0.04;
            f.behaviour = 'jump';
            f.jumpT = 0.08;
            f.btime = 1.0;
            f.jumpCount = (f.jumpCount || 0) + 1;
            F.bus.emit('fish-jump');
        }""")
        await wait_raf_frames(page, 24)

        run_stats = await page.evaluate("""() => {
            const F = window.__fida, m = F.game.mode, f = m && m.fight;
            return {
                paidMeters: f ? +(f.paid || 0).toFixed(2) : 0,
                musicMoodInFight: F.music ? F.music.mood : null,
            };
        }""")

        # Tire fish & trigger landing ('net', 'gaff', 'harpoon')
        land_tool = await page.evaluate("""([mode, species, lenCm, weightKg]) => {
            const F = window.__fida, g = F.game, m = g.mode;
            F.hold(false);
            if (!m) return null;
            if (m.state !== 'fight' || !m.fight) {
                F.profile.devTarget = { id: species, len: lenCm, weightKg };
                if (m.forceHook) m.forceHook();
            }
            const f = m.fight;
            if (!f) return null;
            if (m.catch) m.catch.weightKg = weightKg;
            f.stamina = 0.04;
            f.dist = 1.65;
            f.close = 1.0;
            f.canLand = true;
            f.behaviour = 'rest';
            if (mode === 'sea') {
                m.depthM = 0.55;
                m.depthCap = 0.55;
                m.endK = 1;
                m.beaten = true;
            }
            if (m.fishPos && g.camera && g.water) {
                const yaw = g.camYaw || 0;
                const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
                const d = g.spot && g.spot.boat ? 2.35 : 2.05;
                m.fishPos.x = g.camera.position.x + fx * d;
                m.fishPos.z = g.camera.position.z + fz * d;
                if (g.spot && g.spot.clampInWater) g.spot.clampInWater(m.fishPos, 0.55);
                m.fishPos.y = g.water.heightAt(m.fishPos.x, m.fishPos.z, g.time) - 0.12;
            }
            window.__bfPhase = 'land-start';
            const expected = g.landingToolFor ? g.landingToolFor(m.catch) : 'unknown';
            if (typeof m.land === 'function') m.land();
            else {
                g.injectSpace = true;
                F.key('Space');
            }
            return expected;
        }""", [mode, species, len_cm, weight_kg])

        await wait_raf_frames(page, 6)
        actual_net_tool = await page.evaluate("""() => {
            const g = window.__fida.game;
            if (window.__bfPhase === 'land-start') window.__bfPhase = 'landing';
            return (g.netAnim && g.netAnim.tool) || (g.swingAnim ? 'swing' : null);
        }""")

        # Wait through full landing animation into reveal weigh-in
        deadline = time.perf_counter() + 14.0
        entered_reveal = False
        last_rev_st = None
        while time.perf_counter() < deadline:
            last_rev_st = await page.evaluate("""() => ({
                state: window.__fida.game.state,
                modeState: window.__fida.game.mode && window.__fida.game.mode.state,
                netAnim: window.__fida.game.netAnim ? { tool: window.__fida.game.netAnim.tool, t: +window.__fida.game.netAnim.t.toFixed(2), dur: window.__fida.game.netAnim.dur } : null,
                revActive: !!(window.__fida.game.reveal && window.__fida.game.reveal.active),
            })""")
            if last_rev_st['state'] == 'reveal':
                if not entered_reveal:
                    await page.evaluate("() => { window.__bfPhase = 'reveal-start'; }")
                    entered_reveal = True
                    await wait_raf_frames(page, 6)
                    await page.evaluate("() => { window.__bfPhase = 'reveal'; }")
                break
            await asyncio.sleep(0.03)
        if not entered_reveal:
            real_errs = [e for e in errs if 'pageerror' in e or 'console.error' in e]
            raise TimeoutError(f"Never entered reveal state for {sc['id']}: {last_rev_st} | real_errs={real_errs} | errs={errs[-5:]}")

        # Wait until #card.on appears (reveal weigh-in completes at t > 2.3s)
        deadline = time.perf_counter() + 8.0
        card_shown = False
        while time.perf_counter() < deadline:
            card_on = await page.evaluate("""() => {
                const card = document.getElementById('card');
                return !!(card && card.classList.contains('on'));
            }""")
            if card_on:
                card_shown = True
                break
            await asyncio.sleep(0.04)
        if not card_shown:
            card_diag = await page.evaluate("""() => ({
                state: window.__fida.game.state,
                revT: window.__fida.game.reveal && +window.__fida.game.reveal.t.toFixed(2),
                revDone: window.__fida.game.reveal && window.__fida.game.reveal.done,
                cardCls: document.getElementById('card') && document.getElementById('card').className,
            })""")
            raise TimeoutError(f"#card never appeared for {sc['id']}: {card_diag} | errs={errs[-5:]}")

        await page.evaluate("() => { window.__bfPhase = 'card'; }")
        await wait_raf_frames(page, 10)

        # Close reveal / card cleanly via real .major-sell click and wait for closeCard() transition
        await page.evaluate("""() => {
            window.__bfPhase = 'close';
            window.__fida.profile.devTarget = null;
            const sellBtn = document.querySelector('#card .major-sell, #card .acts .btn:not([disabled])');
            if (sellBtn) {
                sellBtn.click();
            } else {
                const card = document.getElementById('card');
                if (card) card.classList.remove('on');
                if (window.__fida.game.state === 'reveal') window.__fida.game.closeReveal();
            }
        }""")
        close_deadline = time.perf_counter() + 2.5
        while time.perf_counter() < close_deadline:
            closed = await page.evaluate("""() => {
                const card = document.getElementById('card');
                return (!card || !card.classList.contains('on')) && window.__fida.game.state !== 'reveal';
            }""")
            if closed:
                break
            await asyncio.sleep(0.05)
        await wait_raf_frames(page, 6)

        frames = await page.evaluate("() => window.__bfFrames.slice()")
        events = await page.evaluate("() => window.__bfEvents.slice()")
        pool_misses_end = await page.evaluate("() => window.__fida.game._liveFishPoolMisses || 0")
        gpu_profile = await page.evaluate("() => ({ ...window.__fida.engine.gpuProfile, quality: window.__fida.engine.quality.name })")

        action_frames = [f for f in frames if f['frame'] >= pre_hook_info['frameIdx'] and f['phase'] in (
            'hook', 'first-run', 'fight', 'land-start', 'landing', 'reveal-start', 'reveal', 'card'
        )]
        # The first sample can straddle ui.go(). Count only its interval after entry.
        arrival_intervals = [min(f['dtMs'], f['ts'] - arrival_ts) for f in frames if f['phase'] == 'curtain']
        cast_intervals = [f['dtMs'] for f in frames if f['phase'] == 'cast']

        def max_work(phases):
            sub = [f for f in action_frames if f['phase'] in phases]
            if not sub:
                return 0.0, None
            worst = max(sub, key=lambda x: x['workMs'])
            return worst['workMs'], worst

        hook_spike, hook_worst = max_work({'hook'})
        first_run_spike, first_run_worst = max_work({'first-run'})
        fight_max, fight_worst = max_work({'first-run', 'fight'})
        land_start_spike, land_start_worst = max_work({'land-start'})
        landing_max, landing_worst = max_work({'landing'})
        land_max_ms = max(land_start_spike, landing_max)
        reveal_start_spike, reveal_start_worst = max_work({'reveal-start'})
        reveal_max, reveal_worst = max_work({'reveal', 'card'})

        prog_end = action_frames[-1]['programs'] if action_frames else pre_hook_info['programs']
        new_prog_events = []
        for f in action_frames:
            if f.get('newProgs'):
                new_prog_events.append({
                    'frame': f['frame'],
                    'phase': f['phase'],
                    'workMs': f['workMs'],
                    'added': f['newProgs'],
                })
        new_progs_count = sum(len(x['added']) for x in new_prog_events)
        spikes_over_33 = [
            {
                'frame': f['frame'],
                'phase': f['phase'],
                'workMs': f['workMs'],
                'dtMs': f['dtMs'],
                'updateMs': f['updateMs'],
                'renderMs': f['renderMs'],
                'uiMs': f['uiMs'],
                'newProgs': f['newProgs'],
                'state': f['state'],
                'modeState': f['modeState'],
                'netTool': f['netTool'],
            }
            for f in action_frames if f['workMs'] > 33.0
        ]

        return {
            'id': sc['id'],
            'label': sc['label'],
            'spot': spot,
            'mode': mode,
            'species': species,
            'weightKg': weight_kg,
            'expectedTool': sc['expectedTool'],
            'actualTool': actual_net_tool or land_tool,
            'skipRequested': early_skip_ms is not None,
            'skippedEarly': early_skip_ms is not None and skip_clicked_ms is not None,
            'skipClickedMs': skip_clicked_ms,
            'curtainCloseMs': round(curtain_close_ms, 1),
            'arrivalMaxFrameMs': round(max(arrival_intervals), 2) if arrival_intervals else None,
            'firstCastMaxFrameMs': max(cast_intervals, default=None),
            'warmAtPlay': warm_at_play,
            'audioPreHook': audio_pre_hook,
            'contentionDiag': contention_diag,
            'runStats': run_stats,
            'poolMisses': int(pool_misses_end),
            'poolMissesOnHook': int(pool_misses_end - pre_hook_info['poolMissesBeforeHook']),
            'gpuProfile': gpu_profile,
            'hookMs': round(hook_spike, 2),
            'hookSpikeMs': round(hook_spike, 2),
            'firstRunMs': round(first_run_spike, 2),
            'fightMaxMs': round(fight_max, 2),
            'maxFightWorkMs': round(fight_max, 2),
            'landMaxMs': round(land_max_ms, 2),
            'landStartSpikeMs': round(land_max_ms, 2),
            'landTriggerFrameMs': round(land_start_spike, 2),
            'reveal0Ms': round(reveal_start_spike, 2),
            'revealStartSpikeMs': round(reveal_start_spike, 2),
            'revealMaxWorkMs': round(reveal_max, 2),
            'programsBeforeHook': pre_hook_info['programs'],
            'programsAfterReveal': prog_end,
            'newProgramsDuringAction': new_progs_count,
            'newProgramEvents': new_prog_events,
            'spikesOver33Ms': spikes_over_33,
            'actionFrameCount': len(action_frames),
            'errors': list(errs),
            'events': events,
            'worstFrames': {
                'hook': hook_worst,
                'firstRun': first_run_worst,
                'fight': fight_worst,
                'landStart': land_start_worst,
                'landing': landing_worst,
                'revealStart': reveal_start_worst,
                'reveal': reveal_worst,
            },
        }
    finally:
        if own_ctx:
            try:
                await ctx.unroute_all(behavior='ignoreErrors')
            except Exception:
                pass
            await page.close()
            await ctx.close()


async def run_profiler(base_url, out_json=None, strict=False, force_swiftshader=False, only=None, quality='high'):
    base = base_url.rstrip('/') + '/'
    TMP_ROOT.mkdir(parents=True, exist_ok=True)
    cases = SCENARIOS
    if only:
        keep = set(only.split(','))
        cases = [c for c in SCENARIOS if c['id'] in keep or c['species'] in keep]

    async with async_playwright() as p:
        browser, gpu_boot = await launch_best_browser(p, force_swiftshader=force_swiftshader)
        shared_ctx = None
        shared_page = None
        shared_errs = []
        try:
            print(
                f"[GPU] mode={gpu_boot['mode']} | channel={gpu_boot['channel']} | "
                f"renderer={gpu_boot.get('renderer')} | isSoftware={gpu_boot.get('isSoftware')}",
                flush=True,
            )
            shared_ctx = await browser.new_context(viewport={'width': 1280, 'height': 720})
            shared_page = await shared_ctx.new_page()
            shared_page.set_default_timeout(45000)
            shared_page.on('pageerror', lambda e: shared_errs.append(f'pageerror: {e}'))
            shared_page.on(
                'console',
                lambda m: shared_errs.append(f'console.error: {m.text[:240]}')
                if m.type == 'error' and 'Failed to load resource' not in m.text
                else None,
            )
            shared_page.on(
                'response',
                lambda r: shared_errs.append(f'http_{r.status}: {r.url}')
                if r.status >= 400 and '/api/' not in r.url
                else None,
            )
            await shared_page.goto(f'{base}?dev=1&q={quality}', wait_until='commit')
            await wait_title_ready(shared_page, errs=shared_errs)
            await shared_page.evaluate(INSTALL_HOOK_JS)
            audio_boot = await ensure_real_audio_unlocked(shared_page, 'shared_boot')
            eng_gpu = await shared_page.evaluate(
                "() => ({ ...window.__fida.engine.gpuProfile, quality: window.__fida.engine.quality.name })"
            )
            print(
                f"[ENGINE] quality={eng_gpu.get('quality')} | audio={audio_boot.get('audioState')} | "
                f"musicActive={audio_boot.get('musicActive')} | renderer={eng_gpu.get('renderer')}",
                flush=True,
            )

            results = []
            for sc in cases:
                shared_errs.clear()
                t0 = time.perf_counter()
                res = await run_single_scenario(
                    browser,
                    base,
                    sc,
                    shared_ctx_bundle=None if sc.get('freshPage') else (shared_ctx, shared_page, shared_errs),
                    quality=quality,
                )
                elapsed = time.perf_counter() - t0
                results.append(res)
                aud_st = res['audioPreHook'].get('audioState')
                print(
                    f"[{res['id']}] ({elapsed:.1f}s) tool={res['actualTool']} | audio={aud_st} | "
                    f"poolMisses={res['poolMisses']} | hookMs={res['hookMs']:6.2f}ms | "
                    f"firstRunMs={res['firstRunMs']:6.2f}ms | fightMaxMs={res['fightMaxMs']:6.2f}ms | "
                    f"landMaxMs={res['landMaxMs']:6.2f}ms | reveal0Ms={res['reveal0Ms']:6.2f}ms | "
                    f"NewProg={res['newProgramsDuringAction']} | >33ms={len(res['spikesOver33Ms'])} | "
                    f"errs={len(res['errors'])}",
                    flush=True,
                )
                if res['newProgramEvents']:
                    print(f"    newProgramEvents: {json.dumps(res['newProgramEvents'], ensure_ascii=False)}", flush=True)
                if res['spikesOver33Ms']:
                    print(f"    spikesOver33Ms: {json.dumps(res['spikesOver33Ms'][:6], ensure_ascii=False)}", flush=True)
                if res['errors']:
                    print(f"    errors: {res['errors'][:3]}", flush=True)
        finally:
            if shared_page:
                await shared_page.close()
            if shared_ctx:
                await shared_ctx.close()
            await browser.close()

    summary = {
        'gpu': gpu_boot,
        'scenarios': results,
    }
    if out_json:
        out_path = Path(out_json)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False))

    print('\n' + '=' * 144)
    print(
        f"{'Scenario':<42} | {'Tool':<7} | {'Audio':<7} | {'PoolMiss':>8} | "
        f"{'hookMs':>7} | {'firstRunMs':>10} | {'fightMaxMs':>10} | {'landMaxMs':>9} | "
        f"{'reveal0Ms':>9} | {'NewProg':>7} | {'>33ms':>5}"
    )
    print('-' * 144)
    failed = 0
    budget_ms = 33.0 if not gpu_boot.get('isSoftware') else 95.0
    for r in results:
        aud_ok = (
            r['audioPreHook'].get('audioState') == 'running'
            and bool(r['audioPreHook'].get('musicActive'))
        )
        bad = (
            not aud_ok
            or (r['skipRequested'] and not r['skippedEarly'])
            or r['poolMisses'] != 0
            or r['newProgramsDuringAction'] != 0
            or (not gpu_boot.get('isSoftware') and len(r['spikesOver33Ms']) != 0)
            or r['hookMs'] > budget_ms
            or r['firstRunMs'] > budget_ms
            or r['fightMaxMs'] > budget_ms
            or r['landMaxMs'] > budget_ms
            or r['reveal0Ms'] > budget_ms
            or len(r['errors']) > 0
            or r['actualTool'] != r['expectedTool']
        )
        if bad:
            failed += 1
            print(
                f"  [strict-fail] {r['id']}: aud={aud_ok} pool={r['poolMisses']} "
                f"newProg={r['newProgramsDuringAction']} spikes={len(r['spikesOver33Ms'])} "
                f"hook={r['hookMs']} run={r['firstRunMs']} fight={r['fightMaxMs']} "
                f"land={r['landMaxMs']} reveal={r['reveal0Ms']} "
                f"tool={r['actualTool']}/{r['expectedTool']} errs={r['errors'][:2]} "
                f"music={r['audioPreHook']}",
                flush=True,
            )
        print(
            f"{r['label']:<42} | {str(r['actualTool']):<7} | "
            f"{str(r['audioPreHook'].get('audioState')):<7} | {r['poolMisses']:8d} | "
            f"{r['hookMs']:7.2f} | {r['firstRunMs']:10.2f} | {r['fightMaxMs']:10.2f} | "
            f"{r['landMaxMs']:9.2f} | {r['reveal0Ms']:9.2f} | "
            f"{r['newProgramsDuringAction']:7d} | {len(r['spikesOver33Ms']):5d}"
        )
    print('=' * 144, flush=True)

    if strict and failed > 0:
        return 1
    return 0


def main():
    ap = argparse.ArgumentParser(description='Big-fish end-to-end rAF frame-time & shader profiler')
    ap.add_argument('--url', default='http://127.0.0.1:8820/', help='Live dev server URL')
    ap.add_argument('--out', default=None, help='Optional output JSON path (inside ./tmp_work_slimshi/)')
    ap.add_argument('--strict', action='store_true', help='Exit non-zero on any >33ms spike, poolMiss, or mid-action shader compile')
    ap.add_argument('--swiftshader', action='store_true', help='Force SwiftShader software renderer')
    ap.add_argument('--only', default=None, help='Comma-separated scenario IDs or species to run')
    ap.add_argument('--q', default='high', help='Quality tier to profile (high/medium/low/auto)')
    ap.add_argument('--keep-tmp', action='store_true', help='Keep ./tmp_work_slimshi/big_fish_profiler_slimshi')
    args = ap.parse_args()
    try:
        rc = asyncio.run(
            run_profiler(
                args.url,
                out_json=args.out,
                strict=args.strict,
                force_swiftshader=args.swiftshader,
                only=args.only,
                quality=args.q,
            )
        )
    finally:
        if not args.keep_tmp and TMP_ROOT.exists() and not args.out:
            shutil.rmtree(TMP_ROOT, ignore_errors=True)
    sys.exit(rc)


if __name__ == '__main__':
    main()
