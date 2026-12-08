/* Developer panel: reach every feature fast. Only built in developer mode.
   F2 (or the DEV chip) shows and hides it. */

import { SPOTS, MODES, SPECIES, JUNK, RANKS } from './content_slimshi.js';
import { profile, save, dev, addXp, setPlayMode, resetProfile, unlockDex, evaluateDevTargetEcology, autoEquipAndGoForSpecies } from './profile_slimshi.js';
import { bus } from './core_slimshi.js';
import { createDevTour } from './devtour_slimshi.js';

export { evaluateDevTargetEcology, autoEquipAndGoForSpecies };

const css = `
#devpanel { position: fixed; left: 14px; top: 92px; bottom: 14px; width: 300px; z-index: 6; overflow: auto; pointer-events: auto;
  background: rgba(10, 16, 18, .9); color: #d8e2dc; border: 1px solid rgba(160, 200, 190, .25); border-radius: 8px;
  font-family: var(--serif, "Noto Serif SC", "Songti SC", "PingFang SC", "Microsoft YaHei", serif); font-size: 12px; line-height: 1.45; padding: 10px 12px 14px; box-shadow: 0 16px 40px rgba(0,0,0,.5); }
#devpanel.hidden { display: none; }
#devpanel h4 { margin: 12px 0 6px; font-size: 11px; font-weight: 600; color: #8fd0c0; letter-spacing: .04em; }
#devpanel .row { display: flex; flex-wrap: wrap; gap: 4px; }
#devpanel button, #devpanel select { background: rgba(255,255,255,.06); color: #e8efe9; border: 1px solid rgba(255,255,255,.14); border-radius: 4px; padding: 3px 7px; font: inherit; cursor: pointer; }
#devpanel button:hover { background: rgba(143, 208, 192, .2); }
#devpanel button.on { background: #8fd0c0; color: #0a1012; }
#devpanel button.tour-launch {
  width: 100%; margin: 8px 0 2px; padding: 7px 12px; border: 0; border-radius: 999px;
  background: linear-gradient(135deg, #dff5eb 0%, #e3f0fb 100%); color: #1d3a50;
  font-weight: 700; font-size: 12.5px; text-align: center;
  box-shadow: 0 8px 20px -8px rgba(127, 184, 232, .55);
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), filter .18s;
}
#devpanel button.tour-launch:hover { filter: brightness(1.04); transform: translateY(-1px) scale(1.015); }
#devpanel button.tour-launch:active { transform: scale(.96); }
#devpanel .eco-pill {
  margin: 5px 0 4px; padding: 5px 8px; border-radius: 6px; font-size: 11px; line-height: 1.4;
  border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05); color: #cfdcd6;
}
#devpanel .eco-pill.ok {
  background: rgba(36, 118, 86, .34); border-color: rgba(114, 224, 174, .48); color: #dcffef;
}
#devpanel .eco-pill.warn {
  background: rgba(132, 82, 20, .38); border-color: rgba(246, 188, 92, .52); color: #ffeac2;
}
#devpanel button.auto-rig-go {
  width: 100%; margin: 4px 0 5px; padding: 6px 10px; border: 1px solid rgba(246, 208, 120, .55); border-radius: 6px;
  background: linear-gradient(135deg, #f3d78a 0%, #9ce2c6 100%); color: #122422;
  font-weight: 700; font-size: 12px; text-align: center; cursor: pointer;
}
#devpanel button.auto-rig-go:hover { filter: brightness(1.05); }
#devpanel button.auto-rig-go:disabled { opacity: .42; cursor: default; filter: none; }
#devpanel .top { display: flex; justify-content: space-between; align-items: center; }
#devpanel .top b { font-size: 13px; color: #f0d49a; }
#devpanel input[type=range] { width: 120px; vertical-align: middle; }
#devstats { position: fixed; left: 8px; bottom: 34px; z-index: 6; pointer-events: none;
  font: 11px/1.4 ui-monospace, Menlo, Consolas, monospace; color: #cfe8df; background: rgba(8, 14, 16, .78); padding: 4px 10px; border-radius: 4px; }
/* a slim tab on the left edge, half way down: the one place no HUD piece is laid out */
#devchip { position: fixed; left: 0; top: 24%; transform: translateY(-50%); z-index: 6; pointer-events: auto; writing-mode: vertical-rl; font-family: var(--sans, "Inter", "Noto Serif SC", "Songti SC", "PingFang SC", "Microsoft YaHei", serif); font-size: 9px; font-weight: 600; line-height: 1; letter-spacing: .08em;
  color: #0a1012; background: rgba(143,208,192,.85); border: 0; border-radius: 0 4px 4px 0; padding: 7px 1px; width: 11px; cursor: pointer; opacity: .78; }
#devchip:hover { opacity: 1; }
`;

export function createDevPanel(game, ui, engine) {
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const panel = document.createElement('div'); panel.id = 'devpanel'; panel.className = 'hidden';
  const stats = document.createElement('div'); stats.id = 'devstats';
  const chip = document.createElement('button'); chip.id = 'devchip'; chip.className = 'tiny-ok'; chip.textContent = 'DEV F2'; chip.title = 'Developer panel (F2)';
  // Always show #devchip whenever developer mode is active (setActive(on) controls visibility)
  document.body.append(panel, stats, chip);
  const tour = createDevTour(game, ui, engine);
  let active = true;
  const zh = () => profile.settings.lang !== 'en';
  const t = (a, b) => (zh() ? a : b);

  // render stats: off by default (F3 or the panel button turns them on)
  let showStats = new URLSearchParams(location.search).has('stats');
  window.addEventListener('keydown', (e) => { if (e.code === 'F3') { showStats = !showStats; e.preventDefault(); } });
  const row = (...els) => { const d = document.createElement('div'); d.className = 'row'; d.append(...els); return d; };
  const btn = (label, fn, on = false) => { const b = document.createElement('button'); b.textContent = label; if (on) b.className = 'on'; b.onclick = (e) => { e.stopPropagation(); fn(); paint(); }; return b; };
  const head = (txt) => { const h = document.createElement('h4'); h.textContent = txt; return h; };

  function paint() {
    panel.innerHTML = '';
    const top = document.createElement('div'); top.className = 'top';
    const title = document.createElement('b'); title.textContent = t('开发者模式', 'Developer mode');
    top.append(title, btn(t('收起', 'Hide'), () => panel.classList.add('hidden')));
    panel.append(top);

    const tourBtn = document.createElement('button');
    tourBtn.className = 'tour-launch';
    tourBtn.textContent = t('🧭 全功能遍历导览 (F4)', '🧭 16-Stop Feature Tour (F4)');
    tourBtn.onclick = (e) => { e.stopPropagation(); tour.open(); };
    panel.append(tourBtn);

    panel.append(head(t('钓点与钓法', 'Swim and method')));
    for (const s of SPOTS) {
      panel.append(row(...s.modes.map((m) => btn(`${zh() ? s.zh : s.en} · ${zh() ? MODES[m].zh : MODES[m].en}`, () => ui.go(s.id, m), game.spotDef && game.spotDef.id === s.id && game.modeId === m))));
    }
    panel.append(row(btn(t('标题页', 'Title'), () => ui.title()), btn(t('钓点图', 'Map'), () => ui.map()), btn(t('水族馆', 'Aquarium'), () => ui.aquarium())));

    panel.append(head(t('时间与天气', 'Time and weather')));
    panel.append(row(...['dawn', 'morning', 'noon', 'golden', 'dusk', 'night'].map((n) => btn(n, () => { game.setTime(n); ui.renderAll(); }, game.timeName === n))));
    panel.append(row(...['clear', 'cloudy', 'mist', 'rain', 'snow', 'storm'].map((w) => btn(w, () => { game.setTime(game.timeName, w); }, game.weatherName === w))));

    // target fish: every bite is this species until cleared, and a jump to where it lives
    panel.append(head(t('指定鱼种（每一口都是它）', 'Target fish (every bite)')));
    const tsel = document.createElement('select');
    const topt = (v, l) => { const o = document.createElement('option'); o.value = v; o.textContent = l; return o; };
    tsel.append(topt('', t('不指定', 'Off')));
    for (const [id, sp] of Object.entries(SPECIES)) {
      const homes = Object.keys(sp.where || {}).filter((k) => sp.where[k] > 0);
      tsel.append(topt(id, `${sp.zh} ${sp.en} — ${homes.join('/')}`));
    }
    tsel.value = (profile.devTarget && profile.devTarget.id) || '';
    // size: a slider over the species' real length range, read out in cm and kg
    const sizeText = (id, k) => {
      const sp = SPECIES[id]; if (!sp) return '';
      const L = sp.len[0] + (sp.len[1] - sp.len[0]) * k, kg = sp.a * Math.pow(L, sp.b) / 1000;
      return ` ${L.toFixed(0)} cm · ${kg >= 10 ? kg.toFixed(1) : kg.toFixed(2)} kg`;
    };
    const lenK = (id, len) => { const sp = SPECIES[id]; return sp && len ? (len - sp.len[0]) / (sp.len[1] - sp.len[0]) : 0.8; };
    const tq = document.createElement('input'); tq.type = 'range'; tq.min = 0; tq.max = 1000; tq.value = Math.round(lenK(tsel.value, profile.devTarget && profile.devTarget.len) * 1000);
    const tqv = document.createElement('span');
    const ecoPill = document.createElement('div');
    ecoPill.className = 'eco-pill';
    const autoRigBtn = document.createElement('button');
    autoRigBtn.className = 'auto-rig-go';
    autoRigBtn.textContent = t('⚡ 一键配齐最佳钓组并直达钓场', '⚡ Auto-Rig Best Tackle & Go');

    const evalLiveEco = (id) => {
      const curSpotId = (game.spotDef && game.spotDef.id) || profile.lastSpot || 'reservoir';
      const curModeId = game.modeId || profile.lastMode || 'tai';
      const seaRig = game.mode && game.mode.rig ? game.mode.rig : profile.seaRig;
      return evaluateDevTargetEcology(id, curSpotId, curModeId, { seaRig });
    };
    const refreshEcoStatus = () => {
      const id = tsel.value;
      autoRigBtn.disabled = !id;
      if (!id || !SPECIES[id]) {
        ecoPill.className = 'eco-pill';
        ecoPill.textContent = t('未指定目标鱼 · 按当前钓场自然生态咬口', 'Off · Rolling natural native catches');
        return;
      }
      if (dev.forceBypassEco) {
        ecoPill.className = 'eco-pill warn';
        ecoPill.textContent = t('🔓 已开启强制跨生态限制（仅供测试）', '🔓 Force ecology bypass active');
        return;
      }
      const eco = evalLiveEco(id);
      if (eco.ok) {
        ecoPill.className = 'eco-pill ok';
        ecoPill.textContent = t(
          `✅ 当前钓场与饵料对口（${eco.curSummaryZh} · 水深 ${eco.depthRange[0]}–${eco.depthRange[1]}m）`,
          `✅ Habitat & rig matched (${eco.curSummaryEn} · ${eco.depthRange[0]}–${eco.depthRange[1]}m)`
        );
      } else if (eco.marketOnly) {
        ecoPill.className = 'eco-pill warn';
        ecoPill.textContent = t(
          `⚠️ 需前往【海鲜摊】直接购入 · 滤食贝类不咬钩`,
          `⚠️ Market-only bivalve · Click Auto-Rig to buy`
        );
      } else {
        ecoPill.className = 'eco-pill warn';
        ecoPill.textContent = t(
          `⚠️ 需前往【${eco.bestSpotZh}】· 使用【${eco.bestRigDescZh}】· 水深 ${eco.depthRange[0]}–${eco.depthRange[1]}m`,
          `⚠️ Go to [${eco.bestSpotEn}] · Use [${eco.bestRigDescEn}] · ${eco.depthRange[0]}–${eco.depthRange[1]}m`
        );
      }
    };
    const setTarget = () => {
      const sp = SPECIES[tsel.value];
      profile.devTarget = sp ? { id: tsel.value, len: sp.len[0] + (sp.len[1] - sp.len[0]) * (+tq.value / 1000) } : null; save();
      tqv.textContent = sp ? sizeText(tsel.value, +tq.value / 1000) : '';
      refreshEcoStatus();
    };
    tsel.onchange = setTarget;
    tq.oninput = setTarget;
    tqv.textContent = tsel.value ? sizeText(tsel.value, +tq.value / 1000) : '';
    refreshEcoStatus();

    autoRigBtn.onclick = (e) => {
      e.stopPropagation();
      if (!tsel.value) return;
      setTarget();
      autoEquipAndGoForSpecies(tsel.value, ui, game);
      paint();
    };

    panel.append(
      row(tsel),
      row(tq, tqv),
      ecoPill,
      autoRigBtn,
      row(
        btn(t('立即中这条', 'Hook it now'), () => {
          setTarget();
          if (tsel.value && !dev.forceBypassEco) {
            const eco = evalLiveEco(tsel.value);
            if (!eco.ok) {
              bus.emit('dev-target-mismatch', eco);
              return;
            }
          }
          hookNow();
        }),
        btn(t('清除', 'Clear'), () => { profile.devTarget = null; save(); }),
        btn(t('破除生态锁', 'Bypass Eco'), () => { dev.forceBypassEco = !dev.forceBypassEco; }, !!dev.forceBypassEco)
      )
    );
    panel.append(head(t('下一口', 'Next bite')));
    const sel = document.createElement('select');
    const opt = (v, l) => { const o = document.createElement('option'); o.value = v; o.textContent = l; return o; };
    sel.append(opt('', t('按钓点随机', 'Spot default')));
    for (const [id, sp] of Object.entries(SPECIES)) sel.append(opt(id, `${sp.zh} ${sp.en}`));
    for (const [id, j] of Object.entries(JUNK)) sel.append(opt('junk:' + id, `${j.zh} (junk)`));
    sel.append(opt('kind:shiba', t('旺柴', 'Shiba')), opt('kind:lurker', t('潜伏者', 'Lurker')));
    sel.value = dev.nextSpecies || (dev.nextKind ? (JUNK[dev.nextKind] ? 'junk:' + dev.nextKind : 'kind:' + dev.nextKind) : '');
    sel.onchange = () => {
      const v = sel.value; dev.nextSpecies = null; dev.nextKind = null;
      if (v.startsWith('junk:')) dev.nextKind = v.slice(5);
      else if (v.startsWith('kind:')) dev.nextKind = v.slice(5);
      else if (v) dev.nextSpecies = v;
    };
    const q = document.createElement('input'); q.type = 'range'; q.min = 0; q.max = 1000; q.value = 700;
    const qv = document.createElement('span');
    const setNext = () => {
      const sp = SPECIES[sel.value];
      dev.nextQ = Math.round(+q.value / 10);
      dev.nextLen = sp ? sp.len[0] + (sp.len[1] - sp.len[0]) * (+q.value / 1000) : null;
      qv.textContent = sp ? sizeText(sel.value, +q.value / 1000) : ` Fida ${dev.nextQ}`;
    };
    q.oninput = setNext;
    const selChange = sel.onchange; sel.onchange = () => { selChange(); setNext(); };
    setNext();
    panel.append(row(sel), row(q, qv));
    panel.append(row(
      btn(t('立即咬口', 'Bite now'), () => { const m = game.mode; if (m) { m.nextBiteIn = 0; m.nextFollow = 0; if (m.layers && m.state === 'jig') m.rhythm = 1; } }),
      btn(t('直接中鱼', 'Hook it now'), () => hookNow())
    ));

    panel.append(head(t('遛鱼', 'Fight')));
    panel.append(row(
      btn(t('鱼没劲了', 'Tire the fish'), () => { const f = game.mode && game.mode.fight; if (f) { f.stamina = 0.05; f.dist = Math.min(f.dist, 2); } }),
      btn(t('立即抄网', 'Net now'), () => { const m = game.mode; if (m && m.fight) { m.fight.stamina = 0; m.fight.dist = 1.5; m.fight.canLand = true; m.land && m.land(); } }),
      btn(t('断线', 'Snap'), () => { const f = game.mode && game.mode.fight; if (f) f.result = 'snap'; })
    ));

    panel.append(head(t('图鉴', 'Fish log')));
    panel.append(row(btn(t('一键解锁全部图鉴', 'Unlock the whole fish log'), () => { unlockDex(); ui.renderAll(); })));
    panel.append(head(t('资源', 'Resources')));
    panel.append(row(
      btn('+1,000,000', () => { profile.coins += 1e6; save(); ui.renderAll(); }),
      btn(t('+50 窝料', '+50 chum'), () => { profile.chum += 50; save(); ui.renderAll(); }),
      btn(t('+5 雷管', '+5 dynamite'), () => { profile.dynamite += 5; save(); ui.renderAll(); }),
      btn(t('热度满', 'Full heat'), () => { profile.heat = 1; profile.heatAt = Date.now(); save(); ui.renderAll(); }),
      btn(t('+99 质检', '+99 reviews'), () => { profile.reviews += 99; profile.stats.reviews = profile.reviews; save(); ui.renderAll(); })
    ));
    // any rank, up or down, to test how the game looks at each level
    panel.append(row(...RANKS.map((r, i) => btn(zh() ? r.zh : r.en, () => { profile.xp = r.xp; profile.rank = i; profile.stats.rank = i; save(); ui.renderAll(); }, profile.rank === i))));

    panel.append(head(t('画面', 'View')));
    panel.append(row(
      ...['low', 'medium', 'high'].map((n) => btn(n, () => engine.setQuality(n), engine.quality.name === n)),
      btn(t('统计', 'Stats'), () => { showStats = !showStats; }, showStats),
      btn(t('小窗', 'Inset'), () => { game.pipOn = !game.pipOn; }, game.pipOn),
      btn(t('隐藏界面', 'Hide HUD'), () => document.getElementById('hud').classList.toggle('dim'))
    ));

    panel.append(head(t('存档', 'Save')));
    panel.append(row(
      btn(t('切到玩家模式', 'Switch to player mode'), () => { setPlayMode(false); location.search = ''; }),
      btn(t('重置开发存档', 'Reset dev save'), () => { resetProfile(); location.reload(); })
    ));
  }

  function hookNow() {
    const m = game.mode;
    if (!m || game.state !== 'play') return;
    if (game.devAutoHookCurrentMode) {
      game.devAutoHookCurrentMode();
      return;
    }
    if (m.forceHook) m.forceHook();
  }

  chip.onclick = () => { if (!active) return; panel.classList.toggle('hidden'); if (!panel.classList.contains('hidden')) paint(); };
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'F2' || e.code === 'Backquote') { e.preventDefault(); chip.onclick(); }
  });
  bus.on('spot-loaded', () => { if (!panel.classList.contains('hidden')) paint(); });
  bus.on('sea-zone', () => { if (!panel.classList.contains('hidden')) paint(); });
  bus.on('dev-target-mismatch', () => { if (!panel.classList.contains('hidden')) paint(); });
  if (typeof window !== 'undefined' && window.__fida) {
    window.__fida.dev = dev;
    window.__fida.evaluateDevTargetEcology = evaluateDevTargetEcology;
    window.__fida.autoEquipAndGoForSpecies = autoEquipAndGoForSpecies;
  }

  let acc = 0;
  return {
    setActive(on) {
      active = !!on;
      chip.style.display = active ? '' : 'none';
      tour.setActive(active);
      if (!active) { panel.classList.add('hidden'); stats.style.display = 'none'; }
    },
    update(dt) {
      if (!active) return;
      acc += dt;
      if (acc < 0.25) return;
      acc = 0;
      stats.style.display = showStats ? 'block' : 'none';
      if (!showStats) return;
      const s = engine.stats.last;
      const avg = s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
      const info = engine.renderer.info.render;
      const m = game.mode;
      const f = m && m.fight;
      stats.textContent = `${engine.quality.name}  cpu ${avg.toFixed(1)} ms  calls ${info.calls}  tris ${(info.triangles / 1000).toFixed(0)}k  `
        + `${game.spotDef ? game.spotDef.id : ''}/${game.modeId}  ${m ? m.state : ''}`
        + (m && m.signal ? `  sig ${m.signal.type}` : '')
        + (f ? `  T ${f.tension.toFixed(1)}/${f.lineKg}  S ${f.stamina.toFixed(2)}  d ${f.dist.toFixed(1)}  ${f.behaviour}` : '');
    }
  };
}
