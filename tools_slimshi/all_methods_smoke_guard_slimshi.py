#!/usr/bin/env python3
"""Permanent comprehensive smoke & invariant guard across EVERY spot, fishing method, rig, sea zone/station,
special catch (seafood / junk / shiba), devTarget ecological gate, and mid-spot mode switch.

Usage:
  python3 -u tools_slimshi/all_methods_smoke_guard_slimshi.py --url http://127.0.0.1:8820/
"""
import argparse
import asyncio
import math
import sys
import time
from playwright.async_api import async_playwright

BASE_RAF_ARGS = [
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-frame-rate-limit',
    '--autoplay-policy=no-user-gesture-required',
]
HARDWARE_GPU_CANDIDATES = [
    (None, [*BASE_RAF_ARGS, '--use-gl=angle', '--use-angle=metal']),
    ('chrome', [*BASE_RAF_ARGS, '--use-gl=angle', '--use-angle=metal']),
    (None, [*BASE_RAF_ARGS]),
    ('chrome', [*BASE_RAF_ARGS]),
]
SWIFTSHADER_ARGS = [
    *BASE_RAF_ARGS,
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
]

NATURAL_SPOT_MODE_PAIRS = [
    ('ditch', 'tai'),
    ('ditch', 'lure'),
    ('reservoir', 'tai'),
    ('reservoir', 'lure'),
    ('stream', 'fly'),
    ('stream', 'lure'),
    ('villa', 'tai'),
    ('surge', 'tai'),
    ('surge', 'lure'),
    ('ice', 'ice'),
    ('coast', 'lure'),
    ('harbor', 'sea'),
]


async def launch_browser(p):
    for channel, args in [*HARDWARE_GPU_CANDIDATES, (None, SWIFTSHADER_ARGS), ('chrome', SWIFTSHADER_ARGS)]:
        try:
            b = await p.chromium.launch(args=args, **({'channel': channel} if channel else {}))
        except Exception:
            continue
        pg = await b.new_page()
        try:
            info = await pg.evaluate("""() => {
                const gl = document.createElement('canvas').getContext('webgl2');
                if (!gl) return null;
                const dbg = gl.getExtension('WEBGL_debug_renderer_info');
                const ren = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
                return { ok: true, renderer: String(ren || '') };
            }""")
        except Exception:
            info = None
        finally:
            await pg.close()
        if info and info.get('ok'):
            is_sw = 'swiftshader' in info['renderer'].lower() or 'llvmpipe' in info['renderer'].lower()
            return b, info['renderer'], is_sw
        await b.close()
    raise RuntimeError('No WebGL2-capable Chromium/Chrome browser found')


async def wait_title_ready(page, max_ms=8000):
    t0 = time.perf_counter()
    while (time.perf_counter() - t0) * 1000.0 < max_ms:
        ok = await page.evaluate("""() => {
            const F = window.__fida;
            const boot = document.getElementById('boot');
            const bootGone = !boot || boot.classList.contains('gone') || getComputedStyle(boot).pointerEvents === 'none';
            return !!(F && F.ui && F.game && F.engine && bootGone);
        }""")
        if ok:
            return (time.perf_counter() - t0) * 1000.0
        await asyncio.sleep(0.04)
    raise AssertionError(f'Boot/#title did not become ready within {max_ms}ms')


async def install_watchdog_and_helpers(page):
    await page.evaluate("""async () => {
        const profMod = await import('./js_slimshi/profile_slimshi.js');
        const contentMod = await import('./js_slimshi/content_slimshi.js');
        window.__smoke = {
            profMod,
            contentMod,
            maxGapMs: 0,
            maxGapCtx: '',
            lastRafAt: performance.now(),
            nanHits: [],
            mismatchEvents: [],
            resetGap() {
                this.maxGapMs = 0;
                this.maxGapCtx = '';
                this.lastRafAt = performance.now();
            },
            sampleHealth(tag = '') {
                const F = window.__fida;
                if (!F || !F.game || !F.game.camera) return { ok: true };
                const g = F.game;
                const cam = g.camera;
                const bad = [];
                const chkVec = (lbl, v) => {
                    if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y) || !Number.isFinite(v.z)) {
                        bad.push(`${tag}:${lbl}=(${v && v.x},${v && v.y},${v && v.z})`);
                    }
                };
                chkVec('cam.pos', cam.position);
                if (!Number.isFinite(cam.quaternion.x) || !Number.isFinite(cam.quaternion.y)
                    || !Number.isFinite(cam.quaternion.z) || !Number.isFinite(cam.quaternion.w)
                    || !Number.isFinite(g.camYaw) || !Number.isFinite(g.camPitch)) {
                    bad.push(`${tag}:cam.rot=(yaw:${g.camYaw},pitch:${g.camPitch})`);
                }
                if (g.spot && g.spot.angler) chkVec('spot.angler', g.spot.angler);
                if (g.mode && g.mode.rod) {
                    if (g.mode.rod.base) chkVec('rod.base', g.mode.rod.base);
                    if (g.mode.rod.tipPos) chkVec('rod.tipPos', g.mode.rod.tipPos);
                }
                if (bad.length) this.nanHits.push(...bad);
                return { ok: bad.length === 0, bad, maxGapMs: this.maxGapMs, maxGapCtx: this.maxGapCtx };
            }
        };
        const F = window.__fida;
        F.bus.on('dev-target-mismatch', (info) => {
            window.__smoke.mismatchEvents.push({
                targetId: info && info.targetId,
                spotId: info && info.spotId,
                modeId: info && info.modeId,
                reason: info && info.reason,
                toastZh: info && info.toastZh
            });
        });
        for (const m of ['tai', 'lure', 'sea', 'fly', 'ice', 'raid']) {
            F.profile.tutorial[m] = true;
        }
        profMod.dev.biteMul = 1;
        const tickWatch = (now) => {
            const S = window.__smoke;
            const g = F.game;
            const curtain = document.getElementById('curtain');
            const covered = !!(
                !g
                || g.warmingCurtain
                || (curtain && curtain.classList.contains('on'))
                || document.hidden
                || g.state === 'idle'
            );
            if (covered) {
                S.lastRafAt = now;
            } else {
                const dtMs = now - S.lastRafAt;
                S.lastRafAt = now;
                if (dtMs > S.maxGapMs) {
                    S.maxGapMs = dtMs;
                    S.maxGapCtx = `${g.spotDef ? g.spotDef.id : '?'}/${g.modeId}:${g.state}/${g.mode ? g.mode.state : '?'}`;
                }
                S.sampleHealth('raf');
            }
            requestAnimationFrame(tickWatch);
        };
        requestAnimationFrame(tickWatch);
    }""")


async def assert_healthy(page, errs, label, gap_limit_ms=500.0):
    st = await page.evaluate("""(lbl) => {
        const S = window.__smoke;
        const h = S.sampleHealth(lbl);
        return {
            nanHits: S.nanHits.slice(0, 8),
            maxGapMs: S.maxGapMs,
            maxGapCtx: S.maxGapCtx,
            spot: window.__fida.game.spotDef && window.__fida.game.spotDef.id,
            mode: window.__fida.game.modeId,
            state: window.__fida.game.state,
            rigState: window.__fida.game.mode && window.__fida.game.mode.state
        };
    }""", label)
    if errs:
        raise AssertionError(f'[{label}] Console/Page errors detected: {errs[:5]}')
    if st['nanHits']:
        raise AssertionError(f'[{label}] NaN camera/rod position detected: {st["nanHits"]}')
    if st['maxGapMs'] >= gap_limit_ms:
        raise AssertionError(
            f'[{label}] Frame watchdog freeze: maxGapMs={st["maxGapMs"]:.1f}ms >= {gap_limit_ms:.0f}ms at {st["maxGapCtx"]}'
        )
    return st


async def go_to_swim(page, errs, spot_id, mode_id, gap_limit_ms=500.0, timeout_s=24.0):
    await page.evaluate("""([spotId, modeId]) => {
        const F = window.__fida, g = F.game;
        if (g.state === 'reveal') g.closeReveal();
        if (g.state === 'cook') g.closeCook();
        F.ui.modalOpen = false;
        g.uiBlock = false;
        g.paused = false;
        F.hold(false);
        F.ui.go(spotId, modeId);
    }""", [spot_id, mode_id])
    t0 = time.perf_counter()
    while (time.perf_counter() - t0) < timeout_s:
        ready = await page.evaluate("""([spotId, modeId]) => {
            const F = window.__fida, g = F.game;
            const c = document.getElementById('curtain');
            const curtainOff = !c || !c.classList.contains('on');
            return !!(
                curtainOff
                && !g.warmingCurtain
                && g.state === 'play'
                && g.spotDef && g.spotDef.id === spotId
                && g.modeId === modeId
                && g.mode
            );
        }""", [spot_id, mode_id])
        if ready:
            await page.mouse.move(640, 360)
            await page.evaluate('() => window.__smoke.resetGap()')
            await asyncio.sleep(0.08)
            await assert_healthy(page, errs, f'arrive:{spot_id}/{mode_id}', gap_limit_ms)
            return (time.perf_counter() - t0) * 1000.0
        await asyncio.sleep(0.05)
    raise AssertionError(f'Timed out arriving at {spot_id}/{mode_id} within {timeout_s}s')


async def cast_hook_fight_and_land(
    page,
    errs,
    spot_id,
    mode_id,
    *,
    sea_rig=None,
    next_species=None,
    next_kind=None,
    gap_limit_ms=500.0,
    label_extra=''
):
    tag = f'{spot_id}/{mode_id}{":" + label_extra if label_extra else ""}'
    # Prepare tackle cleanly (set nextSpecies/nextKind atomically at forceHook time so nothing consumes it early!)
    await page.evaluate("""({ spotId, modeId, seaRig }) => {
        const F = window.__fida, g = F.game, m = g.mode;
        const { dev, profile } = window.__smoke.profMod;
        if (g.state === 'reveal') g.closeReveal();
        F.hold(false);
        profile.devTarget = null;
        dev.forceBypassEco = false;
        dev.nextSpecies = null;
        dev.nextKind = null;
        profile.line[modeId] = modeId === 'sea' ? 'l200' : 'l40';
        if (modeId === 'lure') {
            profile.reel = { ...(profile.reel || {}), [spotId]: 'spin' };
        }
        if (modeId === 'sea' && m && seaRig) {
            if (seaRig === 'live' && (!m.liveWell || !m.liveWell.length)) {
                const sp = window.__smoke.contentMod.SPECIES.mackerel;
                const baitFish = window.__smoke.profMod.makeFish('mackerel', sp, 45);
                if (m.addLiveBait) m.addLiveBait(baitFish);
            }
            if (m.rig !== seaRig && m.setRig) m.setRig(seaRig);
        }
        if (m && m.reset && m.state !== 'ready' && m.state !== 'drill') m.reset();
    }""", {
        'spotId': spot_id,
        'modeId': mode_id,
        'seaRig': sea_rig,
    })
    await asyncio.sleep(0.06)

    async def atomic_force_hook():
        return await page.evaluate("""({ nextSpecies, nextKind }) => {
            const F = window.__fida, g = F.game, m = g.mode;
            if (!m) return { hooked: false, state: 'no_mode' };
            const { dev } = window.__smoke.profMod;
            dev.nextSpecies = nextSpecies || null;
            dev.nextKind = nextKind || null;
            dev.nextQ = 72;
            dev.nextLen = null;
            if (m.forceHook) m.forceHook();
            return { hooked: !!(m.fight || m.state === 'fight' || g.state === 'reveal'), state: m.state };
        }""", {'nextSpecies': next_species, 'nextKind': next_kind})

    # Execute authentic mode-specific cast / drop -> atomic forceHook (with 1 clean retry if cast landed on bank/snag)
    for attempt in range(3):
        if mode_id == 'tai':
            await page.evaluate("() => { window.__fida.aim(0, 0.02); window.__fida.hold(true); }")
            await asyncio.sleep(0.24)
            await page.evaluate("() => { window.__fida.hold(false); }")
            t0 = time.perf_counter()
            while (time.perf_counter() - t0) < 3.0:
                st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
                if st in ('wait', 'float', 'settle', 'sink', 'bite'):
                    break
                await asyncio.sleep(0.05)
            await asyncio.sleep(0.12)

        elif mode_id == 'lure':
            await page.evaluate("() => { window.__fida.hold(false); const m = window.__fida.game.mode; if (m && m.state !== 'ready' && m.reset) m.reset(); }")
            await asyncio.sleep(0.05)
            await page.evaluate("() => { window.__fida.aim(0.0, 0.05); window.__fida.hold(true); }")
            await asyncio.sleep(0.32)
            await page.evaluate("() => { window.__fida.hold(false); }")
            t0 = time.perf_counter()
            while (time.perf_counter() - t0) < 4.5:
                st = await page.evaluate("""() => {
                    const F = window.__fida, g = F.game, m = g.mode;
                    if (!m) return '';
                    if (m.state === 'nested' && m.untangle) m.untangle(true);
                    if (m.state === 'snag') { g.injectTwitch = true; m.state = 'retrieve'; }
                    return m.state;
                }""")
                if st == 'letout':
                    await page.evaluate("() => { window.__fida.hold(true); }")
                    await asyncio.sleep(0.05)
                    await page.evaluate("() => { window.__fida.hold(false); }")
                elif st in ('retrieve', 'bite'):
                    break
                await asyncio.sleep(0.04)

        elif mode_id == 'fly':
            await page.evaluate("() => { const m = window.__fida.game.mode; if (m && m.state !== 'ready' && m.reset) m.reset(); }")
            await asyncio.sleep(0.04)
            for _ in range(2):
                await page.evaluate("() => { window.__fida.aim(0.0, 0.06); window.__fida.hold(true); }")
                await asyncio.sleep(0.34)
                await page.evaluate("() => { window.__fida.hold(false); }")
                await asyncio.sleep(0.26)
            t0 = time.perf_counter()
            while (time.perf_counter() - t0) < 3.0:
                st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
                if st == 'drift':
                    break
                await asyncio.sleep(0.05)
            await page.evaluate("() => { window.__fida.game.injectTwitch = true; }")
            await asyncio.sleep(0.06)

        elif mode_id == 'ice':
            if attempt == 0 and not label_extra:
                await page.evaluate("() => { window.__fida.game.injectR = true; }")
                await asyncio.sleep(0.08)
            t0 = time.perf_counter()
            await page.evaluate("() => { window.__fida.hold(true); }")
            while (time.perf_counter() - t0) < 6.5:
                st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
                if st != 'drill':
                    await page.evaluate("() => { window.__fida.hold(false); }")
                if st in ('ready', 'drop', 'jig', 'bite'):
                    break
                await asyncio.sleep(0.05)
            await page.evaluate("() => { window.__fida.hold(false); }")
            await asyncio.sleep(0.06)
            st_now = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
            if st_now == 'ready':
                await page.evaluate("() => { window.__fida.hold(true); }")
                await asyncio.sleep(0.05)
                await page.evaluate("() => { window.__fida.hold(false); }")
                await asyncio.sleep(0.42)
            st_now = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
            if st_now == 'drop':
                await page.evaluate("() => { window.__fida.hold(true); }")
                await asyncio.sleep(0.05)
                await page.evaluate("() => { window.__fida.hold(false); }")
                await asyncio.sleep(0.06)

        elif mode_id == 'sea':
            eff_rig = sea_rig or 'jig'
            if eff_rig == 'topwater':
                await page.evaluate("() => { window.__fida.aim(0.0, 0.04); window.__fida.hold(true); }")
                await asyncio.sleep(0.26)
                await page.evaluate("() => { window.__fida.hold(false); }")
                t0 = time.perf_counter()
                while (time.perf_counter() - t0) < 3.5:
                    st = await page.evaluate("() => window.__fida.game.mode && window.__fida.game.mode.state")
                    if st in ('retrieve', 'strike'):
                        break
                    await asyncio.sleep(0.05)
            else:
                await page.evaluate("() => { window.__fida.hold(true); }")
                await asyncio.sleep(0.06)
                await page.evaluate("() => { window.__fida.hold(false); }")
                need_d = 3.6 if eff_rig == 'live' else 2.2
                t0 = time.perf_counter()
                while (time.perf_counter() - t0) < 3.5:
                    d_ok = await page.evaluate(f"() => {{ const m = window.__fida.game.mode; return !!(m && (m.depthM >= {need_d} || m.state === 'bottom')); }}")
                    if d_ok:
                        break
                    await asyncio.sleep(0.05)
                await page.evaluate("() => { window.__fida.hold(true); }")
                await asyncio.sleep(0.06)
                await page.evaluate("() => { window.__fida.hold(false); }")
                await asyncio.sleep(0.10)

        hk = await atomic_force_hook()
        if hk.get('hooked'):
            break
    else:
        raise AssertionError(f'[{tag}] Failed to hook catch after 3 attempts: last={hk}')

    await asyncio.sleep(0.10)
    await assert_healthy(page, errs, f'hooked:{tag}', gap_limit_ms)

    # Play the fight briefly in real rAF, then tire & trigger authentic landing into 'reveal'
    await page.evaluate("""() => {
        const F = window.__fida, m = F.game.mode;
        if (m && m.fight) F.hold(true);
    }""")
    await asyncio.sleep(0.26)
    await assert_healthy(page, errs, f'fighting:{tag}', gap_limit_ms)

    t0 = time.perf_counter()
    landed_catch = None
    while (time.perf_counter() - t0) < 9.0:
        snap = await page.evaluate("""() => {
            const F = window.__fida, g = F.game, m = g.mode;
            if (g.state === 'reveal' && g.catch) {
                return {
                    done: true,
                    kind: g.catch.kind,
                    id: g.catch.id,
                    kg: g.catch.weightKg
                };
            }
            if (m && m.fight) {
                m.fight.stamina = Math.min(m.fight.stamina, 0.02);
                m.fight.dist = Math.min(m.fight.dist, 1.35);
                if (typeof m.depthM === 'number') m.depthM = Math.min(m.depthM, 0.9);
                m.fight.canLand = true;
                F.hold(false);
                g.injectSpace = true;
                F.key('Space');
                if (typeof m.land === 'function' && m.state === 'fight') m.land();
            } else if (m && m.state === 'landing') {
                g.injectSpace = true;
                F.key('Space');
            }
            return { done: false, gState: g.state, mState: m && m.state };
        }""")
        if snap.get('done'):
            landed_catch = snap
            break
        await asyncio.sleep(0.06)

    if not landed_catch:
        st_dbg = await page.evaluate("() => window.__fida.state()")
        raise AssertionError(f'[{tag}] Did not reach reveal within 9s: {st_dbg}')

    await assert_healthy(page, errs, f'reveal:{tag}', gap_limit_ms)
    await page.evaluate("() => { window.__fida.hold(false); window.__fida.game.closeReveal(); }")
    await asyncio.sleep(0.06)
    post_state = await page.evaluate("() => window.__fida.game.state")
    assert post_state == 'play', f'[{tag}] Expected game.state=="play" after closeReveal, got {post_state}'
    return landed_catch


async def test_harbor_sea_zones_stations_and_rigs(page, errs, gap_limit_ms):
    await go_to_swim(page, errs, 'harbor', 'sea', gap_limit_ms)
    # Wait for background shader warmup to settle so we can assert NewProg == 0 across all 3 sea zones
    t_warm = time.perf_counter()
    while (time.perf_counter() - t_warm) < 6.0:
        w_ready = await page.evaluate("() => !window.__fida.game.warmup || !!window.__fida.game.warmup.status.ready")
        if w_ready:
            break
        await asyncio.sleep(0.06)
    await page.evaluate('() => window.__smoke.resetGap()')

    prog_before = await page.evaluate("() => window.__fida.engine.renderer.info.programs.length")

    # 1. Switch across all 3 sea zones ('reef', 'kuroshio', 'trench') and verify 3D sub-scene visibility + NewProg == 0
    for zid in ('reef', 'kuroshio', 'trench', 'reef', 'kuroshio'):
        z_info = await page.evaluate("""(zoneId) => {
            const sp = window.__fida.game.spot;
            sp.setSeaZone(zoneId);
            if (window.__fida.game.mode && window.__fida.game.mode.reset) window.__fida.game.mode.reset();
            const zg = sp.zoneGroups || {};
            return {
                active: sp.seaZoneId,
                reefVis: !!(zg.reef && zg.reef.visible),
                kuroVis: !!(zg.kuroshio && zg.kuroshio.visible),
                trenchVis: !!(zg.trench && zg.trench.visible),
                coastVis: !!(zg.coast && zg.coast.visible),
                vistaVis: !!(zg.vista && zg.vista.visible)
            };
        }""", zid)
        await asyncio.sleep(0.12)
        await assert_healthy(page, errs, f'sea-zone:{zid}', gap_limit_ms)
        assert z_info['active'] == zid, f'Expected seaZoneId={zid}, got {z_info}'
        assert z_info['reefVis'] == (zid == 'reef'), f'reef visibility mismatch on {zid}: {z_info}'
        assert z_info['kuroVis'] == (zid == 'kuroshio'), f'kuroshio visibility mismatch on {zid}: {z_info}'
        assert z_info['trenchVis'] == (zid == 'trench'), f'trench visibility mismatch on {zid}: {z_info}'
        if zid == 'trench':
            assert not z_info['coastVis'] and not z_info['vistaVis'], f'trench must hide land & vista for 360° open sea: {z_info}'
        else:
            assert z_info['coastVis'] and z_info['vistaVis'], f'{zid} should keep coast & vista visible: {z_info}'

    prog_after = await page.evaluate("() => window.__fida.engine.renderer.info.programs.length")
    new_prog = max(0, prog_after - prog_before)
    assert new_prog == 0, f'Expected NewProg=0 across sea zone switches, got +{new_prog} ({prog_before}->{prog_after})'

    # 2. Switch across all 3 sea stations ('port', 'stern', 'bow') via bus.emit('sea-station', stId) / setStation
    #    and verify smooth deck position + smooth camYaw/camPitch animation!
    for st_id in ('stern', 'bow', 'port'):
        pre = await page.evaluate("""(sid) => {
            const F = window.__fida, g = F.game, sp = g.spot;
            const yaw0 = g.camYaw;
            const pos0 = sp.angler.clone();
            F.bus.emit('sea-station', sid);
            const target = sp.deckStations.find((s) => s.id === sid);
            const goalYaw = Math.atan2(-target.look.x, -target.look.z);
            const goalPitch = Math.asin(Math.max(-1, Math.min(1, target.look.y)));
            return {
                stationId: sp.stationId,
                yawImmediate: g.camYaw,
                yaw0,
                goalYaw,
                goalPitch,
                animActive: !!g.stationAnim,
                pos0: [pos0.x, pos0.y, pos0.z],
                goalPos: [target.pos.x, target.pos.y, target.pos.z]
            };
        }""", st_id)
        assert pre['stationId'] == st_id and pre['animActive'], f'Station {st_id} did not start smooth stationAnim: {pre}'
        await asyncio.sleep(0.18)
        mid = await page.evaluate("() => ({ yaw: window.__fida.game.camYaw, pos: [window.__fida.game.spot.angler.x, window.__fida.game.spot.angler.y, window.__fida.game.spot.angler.z] })")
        await asyncio.sleep(0.48)
        end = await page.evaluate("""() => ({
            yaw: window.__fida.game.camYaw,
            pitch: window.__fida.game.camPitch,
            animActive: !!window.__fida.game.stationAnim,
            pos: [window.__fida.game.spot.angler.x, window.__fida.game.spot.angler.y, window.__fida.game.spot.angler.z]
        })""")
        await assert_healthy(page, errs, f'sea-station:{st_id}', gap_limit_ms)
        yaw_err = abs(math.atan2(math.sin(end['yaw'] - pre['goalYaw']), math.cos(end['yaw'] - pre['goalYaw'])))
        pitch_err = abs(end['pitch'] - pre['goalPitch'])
        pos_err = math.dist(end['pos'], pre['goalPos'])
        assert yaw_err < 0.03 and pitch_err < 0.03 and pos_err < 0.08, (
            f'Station {st_id} failed to converge: yawErr={yaw_err:.4f}, pitchErr={pitch_err:.4f}, posErr={pos_err:.4f}, mid={mid}, end={end}'
        )

    # 3. Test all 3 sea rigs ('jig', 'live', 'topwater') end-to-end
    c_jig = await cast_hook_fight_and_land(page, errs, 'harbor', 'sea', sea_rig='jig', gap_limit_ms=gap_limit_ms, label_extra='rig=jig')
    c_live = await cast_hook_fight_and_land(page, errs, 'harbor', 'sea', sea_rig='live', gap_limit_ms=gap_limit_ms, label_extra='rig=live')
    c_top = await cast_hook_fight_and_land(page, errs, 'harbor', 'sea', sea_rig='topwater', gap_limit_ms=gap_limit_ms, label_extra='rig=topwater')
    return {
        'newProg': new_prog,
        'rigs': {'jig': c_jig['id'], 'live': c_live['id'], 'topwater': c_top['id']},
    }


async def test_raid_mode(page, errs, gap_limit_ms):
    await go_to_swim(page, errs, 'neighbor', 'raid', gap_limit_ms)
    # Test pond zone toggle ('fresh' <-> 'salt') + live landing-net scoop -> reveal -> closeReveal
    await page.evaluate("""() => {
        const sp = window.__fida.game.spot;
        if (sp && sp.setPondZone) sp.setPondZone('salt');
    }""")
    await asyncio.sleep(0.25)
    await assert_healthy(page, errs, 'raid:salt-zone', gap_limit_ms)
    await page.evaluate("""() => {
        const sp = window.__fida.game.spot;
        if (sp && sp.setPondZone) sp.setPondZone('fresh');
    }""")
    await asyncio.sleep(0.25)
    scoop_started = await page.evaluate("""() => {
        const F = window.__fida, g = F.game, m = g.mode, sp = g.spot;
        const target = sp && sp.fishes && sp.fishes.find((f) => f && f.alive && !f.guarded);
        if (!target || !m || !m.startTargetScoop) return false;
        m.startTargetScoop(target, { ok: true, cool: 1.95 });
        return true;
    }""")
    assert scoop_started, 'neighbor/raid failed to find an unguarded pond fish to scoop'
    t0 = time.perf_counter()
    raid_catch = None
    while (time.perf_counter() - t0) < 6.0:
        st = await page.evaluate("""() => {
            const g = window.__fida.game;
            return g.state === 'reveal' && g.catch ? { id: g.catch.id, kind: g.catch.kind } : null;
        }""")
        if st:
            raid_catch = st
            break
        await asyncio.sleep(0.06)
    assert raid_catch is not None, 'neighbor/raid scoop did not reach reveal within 6s'
    await assert_healthy(page, errs, 'raid:reveal', gap_limit_ms)
    await page.evaluate("() => window.__fida.game.closeReveal()")
    await asyncio.sleep(0.08)
    return raid_catch


async def test_specials_and_seafood(page, errs, gap_limit_ms):
    results = {}
    # 1. Junk ('sock') & Seafood 'prawn' at ditch/tai
    await go_to_swim(page, errs, 'ditch', 'tai', gap_limit_ms)
    c_junk = await cast_hook_fight_and_land(page, errs, 'ditch', 'tai', next_kind='sock', gap_limit_ms=gap_limit_ms, label_extra='junk:sock')
    assert c_junk['kind'] == 'sock' or c_junk['id'] == 'sock', f'Expected junk sock, got {c_junk}'
    results['junk'] = c_junk['id']

    c_prawn = await cast_hook_fight_and_land(page, errs, 'ditch', 'tai', next_species='prawn', gap_limit_ms=gap_limit_ms, label_extra='seafood:prawn')
    assert c_prawn['id'] == 'prawn', f'Expected prawn, got {c_prawn}'
    results['prawn'] = c_prawn['id']

    # 2. Seafood 'crab' & 'squid' at coast/lure
    await go_to_swim(page, errs, 'coast', 'lure', gap_limit_ms)
    c_crab = await cast_hook_fight_and_land(page, errs, 'coast', 'lure', next_species='crab', gap_limit_ms=gap_limit_ms, label_extra='seafood:crab')
    assert c_crab['id'] == 'crab', f'Expected crab, got {c_crab}'
    results['crab'] = c_crab['id']

    await page.evaluate("() => window.__fida.game.setTime('night')")
    c_squid = await cast_hook_fight_and_land(page, errs, 'coast', 'lure', next_species='squid', gap_limit_ms=gap_limit_ms, label_extra='seafood:squid')
    assert c_squid['id'] == 'squid', f'Expected squid, got {c_squid}'
    results['squid'] = c_squid['id']

    # 3. Seafood 'scallop' (market-only bivalve: ecological gate blocks rod, market/autoEquip logs it cleanly)
    scallop_res = await page.evaluate("""() => {
        const { evaluateDevTargetEcology, recordMarket, profile } = window.__smoke.profMod;
        const eco = evaluateDevTargetEcology('scallop', 'coast', 'lure');
        const c = recordMarket('scallop');
        return { ecoOk: eco.ok, reason: eco.reason, logged: !!(profile.dex && profile.dex.scallop), id: c && c.id };
    }""")
    assert not scallop_res['ecoOk'] and scallop_res['reason'] == 'market_only' and scallop_res['logged'], f'Scallop check failed: {scallop_res}'
    results['scallop'] = 'market_logged'

    # 4. 'shiba' at harbor/sea
    await go_to_swim(page, errs, 'harbor', 'sea', gap_limit_ms)
    c_shiba = await cast_hook_fight_and_land(page, errs, 'harbor', 'sea', sea_rig='jig', next_kind='shiba', gap_limit_ms=gap_limit_ms, label_extra='special:shiba')
    assert c_shiba['kind'] == 'shiba' or c_shiba['id'] == 'shiba', f'Expected shiba, got {c_shiba}'
    results['shiba'] = c_shiba['id']
    return results


async def test_dev_target_ecological_gate(page, errs, gap_limit_ms):
    # Case A: Bluefin Tuna at muddy ditch -> blocked, emits dev-target-mismatch, rolls native ditch catch!
    await go_to_swim(page, errs, 'ditch', 'tai', gap_limit_ms)
    mismatch_a = await page.evaluate("""() => {
        const { profile, dev, rollBite, evaluateDevTargetEcology } = window.__smoke.profMod;
        window.__smoke.mismatchEvents.length = 0;
        dev.forceBypassEco = false;
        dev.nextSpecies = null;
        dev.nextKind = null;
        profile.devTarget = { id: 'bluefin', len: 185 };
        const eco = evaluateDevTargetEcology('bluefin', 'ditch', 'tai');
        const rolled = rollBite({ spotId: 'ditch', mode: 'tai', bait: 'worm', depth: 1.0 });
        return {
            ecoOk: eco.ok,
            bestSpot: eco.bestSpotId,
            rolledId: rolled && rolled.id,
            rolledKind: rolled && rolled.kind,
            mismatches: window.__smoke.mismatchEvents.length
        };
    }""")
    assert not mismatch_a['ecoOk'] and mismatch_a['rolledId'] != 'bluefin' and mismatch_a['mismatches'] >= 1, (
        f'Bluefin in ditch was not blocked by ecological gate: {mismatch_a}'
    )

    # Case B: Mandarin Fish on sweetcorn at reservoir/tai -> blocked! Then 1-click autoEquipAndGoForSpecies('mandarin') -> matched!
    await go_to_swim(page, errs, 'reservoir', 'tai', gap_limit_ms)
    mismatch_b = await page.evaluate("""() => {
        const { profile, dev, rollBite, evaluateDevTargetEcology } = window.__smoke.profMod;
        window.__smoke.mismatchEvents.length = 0;
        dev.forceBypassEco = false;
        profile.bait = 'corn';
        profile.liveBait = null;
        profile.devTarget = { id: 'mandarin', len: 44 };
        const eco = evaluateDevTargetEcology('mandarin', 'reservoir', 'tai', { bait: 'corn' });
        const rolled = rollBite({ spotId: 'reservoir', mode: 'tai', bait: 'corn', depth: 2.0 });
        return {
            ecoOk: eco.ok,
            rolledId: rolled && rolled.id,
            mismatches: window.__smoke.mismatchEvents.length
        };
    }""")
    assert not mismatch_b['ecoOk'] and mismatch_b['rolledId'] != 'mandarin' and mismatch_b['mismatches'] >= 1, (
        f'Mandarin on sweetcorn was not blocked by ecological gate: {mismatch_b}'
    )

    # Trigger autoEquipAndGoForSpecies('mandarin', ui, game) and verify arrival + ecological match!
    auto_plan = await page.evaluate("""() => {
        const F = window.__fida;
        const { autoEquipAndGoForSpecies } = window.__smoke.profMod;
        return autoEquipAndGoForSpecies('mandarin', F.ui, F.game);
    }""")
    assert auto_plan and auto_plan.get('ok'), f'autoEquipAndGoForSpecies failed: {auto_plan}'
    t0 = time.perf_counter()
    while (time.perf_counter() - t0) < 22.0:
        ready = await page.evaluate("""([spotId, modeId]) => {
            const g = window.__fida.game;
            const c = document.getElementById('curtain');
            return (!c || !c.classList.contains('on')) && !g.warmingCurtain && g.state === 'play'
                && g.spotDef && g.spotDef.id === spotId && g.modeId === modeId;
        }""", [auto_plan['spotId'], auto_plan['modeId']])
        if ready:
            break
        await asyncio.sleep(0.05)
    await page.evaluate('() => window.__smoke.resetGap()')
    matched = await page.evaluate("""() => {
        const F = window.__fida, g = F.game;
        const { profile, rollBite, evaluateDevTargetEcology } = window.__smoke.profMod;
        const eco = evaluateDevTargetEcology('mandarin', g.spotDef.id, g.modeId);
        const rolled = rollBite({ spotId: g.spotDef.id, mode: g.modeId, lure: profile.lure, bait: profile.bait });
        profile.devTarget = null;
        return { ecoOk: eco.ok, rolledId: rolled && rolled.id, spot: g.spotDef.id, mode: g.modeId, lure: profile.lure };
    }""")
    assert matched['ecoOk'] and matched['rolledId'] == 'mandarin', f'After Auto-Rig & Go, mandarin did not match: {matched}'
    await assert_healthy(page, errs, 'devTarget-eco-gate', gap_limit_ms)
    return {'ditchBlocked': True, 'cornBlocked': True, 'autoRigMatched': matched}


async def test_mid_spot_mode_switching(page, errs, gap_limit_ms):
    # reservoir: tai <-> lure, then stream: fly <-> lure -> fly
    await go_to_swim(page, errs, 'reservoir', 'tai', gap_limit_ms)
    for m in ('lure', 'tai', 'lure'):
        await page.evaluate(f"() => {{ window.__fida.game.setMode('{m}'); window.__smoke.resetGap(); }}")
        await asyncio.sleep(0.14)
        cur_m = await page.evaluate("() => window.__fida.game.modeId")
        assert cur_m == m, f'Expected modeId={m} at reservoir, got {cur_m}'
        await assert_healthy(page, errs, f'switch:reservoir->{m}', gap_limit_ms)

    await go_to_swim(page, errs, 'stream', 'fly', gap_limit_ms)
    for m in ('lure', 'fly', 'lure', 'fly'):
        await page.evaluate(f"() => {{ window.__fida.game.setMode('{m}'); window.__smoke.resetGap(); }}")
        await asyncio.sleep(0.14)
        cur_m = await page.evaluate("() => window.__fida.game.modeId")
        assert cur_m == m, f'Expected modeId={m} at stream, got {cur_m}'
        await assert_healthy(page, errs, f'switch:stream->{m}', gap_limit_ms)
    return True


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='http://127.0.0.1:8820/')
    ap.add_argument('--gap-limit-ms', type=float, default=500.0)
    args = ap.parse_args()
    base_url = args.url.rstrip('/') + '/'
    gap_limit = args.gap_limit_ms

    suite_t0 = time.perf_counter()
    passed_steps = 0
    total_steps = len(NATURAL_SPOT_MODE_PAIRS) + 4  # 12 natural pairs (harbor/sea tests 3 rigs + 3 zones + 3 stations) + raid + specials/seafood + ecoGate + modeSwitch

    async with async_playwright() as p:
        browser, gpu_renderer, is_sw = await launch_browser(p)
        print(f'[SMOKE GUARD] WebGL2 Renderer: {gpu_renderer} (software={is_sw})', flush=True)
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 720})
        page = await ctx.new_page()
        page.set_default_timeout(30000)
        errs = []
        page.on('pageerror', lambda e: errs.append(f'pageerror: {str(e)[:280]}'))
        page.on(
            'console',
            lambda m: errs.append(f'console.error: {m.text[:260]}')
            if m.type == 'error' and 'Failed to load resource' not in m.text
            else None,
        )
        page.on(
            'response',
            lambda r: errs.append(f'http_{r.status}: {r.url}')
            if r.status >= 400 and '/api/' not in r.url
            else None,
        )

        try:
            await page.bring_to_front()
            q_tier = 'low' if is_sw else 'medium'
            await page.goto(f'{base_url}?dev=1&q={q_tier}', wait_until='commit')
            boot_ms = await wait_title_ready(page)
            await page.bring_to_front()
            await page.mouse.click(640, 360)
            await install_watchdog_and_helpers(page)
            print(f'[BOOT] #title ready in {boot_ms:.0f}ms (q={q_tier})', flush=True)

            # 1. Every natural (spotId, modeId) pair across all 8 fishing spots
            for spot_id, mode_id in NATURAL_SPOT_MODE_PAIRS:
                step_t0 = time.perf_counter()
                if spot_id == 'harbor' and mode_id == 'sea':
                    sea_res = await test_harbor_sea_zones_stations_and_rigs(page, errs, gap_limit)
                    dt_s = time.perf_counter() - step_t0
                    passed_steps += 1
                    print(
                        f'  [PASS] {spot_id}/{mode_id} (3 zones NewProg={sea_res["newProg"]}, 3 stations, 3 rigs={sea_res["rigs"]}) [{dt_s:.1f}s]',
                        flush=True,
                    )
                else:
                    await go_to_swim(page, errs, spot_id, mode_id, gap_limit)
                    c = await cast_hook_fight_and_land(page, errs, spot_id, mode_id, gap_limit_ms=gap_limit)
                    dt_s = time.perf_counter() - step_t0
                    passed_steps += 1
                    print(f'  [PASS] {spot_id}/{mode_id} -> landed {c["id"]} ({c.get("kg", 0)}kg) [{dt_s:.1f}s]', flush=True)

            # 2. Raid mode ('neighbor', 'raid')
            t0 = time.perf_counter()
            raid_c = await test_raid_mode(page, errs, gap_limit)
            passed_steps += 1
            print(f'  [PASS] neighbor/raid -> pond zones + scooped {raid_c["id"]} [{time.perf_counter() - t0:.1f}s]', flush=True)

            # 3. Seafood (prawn, crab, squid, scallop), junk, and shiba
            t0 = time.perf_counter()
            sp_res = await test_specials_and_seafood(page, errs, gap_limit)
            passed_steps += 1
            print(f'  [PASS] specials & seafood -> {sp_res} [{time.perf_counter() - t0:.1f}s]', flush=True)

            # 4. Developer devTarget Ecological Gate + 1-Click Auto-Rig & Go
            t0 = time.perf_counter()
            eco_res = await test_dev_target_ecological_gate(page, errs, gap_limit)
            passed_steps += 1
            print(f'  [PASS] devTarget ecological gate + 1-click Auto-Rig -> {eco_res["autoRigMatched"]} [{time.perf_counter() - t0:.1f}s]', flush=True)

            # 5. Mid-spot mode switching (tai <-> lure <-> fly)
            t0 = time.perf_counter()
            await test_mid_spot_mode_switching(page, errs, gap_limit)
            passed_steps += 1
            print(f'  [PASS] mid-spot mode switching (reservoir tai<->lure, stream fly<->lure) [{time.perf_counter() - t0:.1f}s]', flush=True)

            final_health = await assert_healthy(page, errs, 'final', gap_limit)
            elapsed = time.perf_counter() - suite_t0
            print(
                f'\nALL METHODS SMOKE GUARD: {passed_steps}/{total_steps} (100% PASS) in {elapsed:.1f}s '
                f'| maxPlayFrameGap={final_health["maxGapMs"]:.1f}ms (<{gap_limit:.0f}ms) | errors=0 | NaNs=0',
                flush=True,
            )
        finally:
            await page.close()
            await ctx.close()
            await browser.close()


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except Exception as exc:
        print(f'\n[SMOKE GUARD FAILED] {exc}', file=sys.stderr, flush=True)
        sys.exit(1)
