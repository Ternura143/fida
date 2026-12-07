/* Where the HUD's movable pieces sit this frame.

   The play comes first: the picture-in-picture circle, the target (the float, the lure or the
   fish) and, more softly, the line between the rod tip and the target. Each movable piece has
   a short list of places it may sit, best first, and takes the first one that is on screen,
   clear of the fixed furniture (the swim name, the ledger, the docks), clear of the pieces
   placed before it (including #sonar and #flasher) and clear of the play. A piece stays where
   it is while that place is still clear, moves away quickly when the fish or inset comes near,
   and only goes back to a better place once that has been clear for a while, so nothing hops.

   piece: { el, places: [(ctx, w, h, taken) -> {x, y} | null], when: () -> bool,
            fit: optional (ctx, el, taken) -> sets the piece's size before it is measured }
   ctx:   { W, H, pad, crit: [rect], soft: [rect], taken: [rect] }   rect = {x, y, r, b} */

export const rect = (x, y, w, h) => ({ x, y, r: x + w, b: y + h });
export const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; };
const hit = (a, b, m = 0) => a.x < b.r + m && a.r > b.x - m && a.y < b.b + m && a.b > b.y - m;
const hitsAny = (a, list, m = 0) => list.some((b) => hit(a, b, m));

/* Free stretches of a horizontal band [y0, y1] once the obstacles crossing it are cut out. */
export function gaps(ctx, y0, y1, obstacles) {
  const cuts = obstacles.filter((o) => o.y < y1 && o.b > y0).map((o) => [o.x - 8, o.r + 8]).sort((a, b) => a[0] - b[0]);
  const out = [];
  let x = ctx.pad;
  for (const [a, b] of cuts) { if (a > x) out.push([x, a]); x = Math.max(x, b); }
  if (ctx.W - ctx.pad > x) out.push([x, ctx.W - ctx.pad]);
  return out;
}

/* The spot nearest the middle of the screen, in a band, where a piece w wide fits. */
export function centred(ctx, y, w, h, obstacles) {
  let best = null, bd = 1e9;
  for (const [a, b] of gaps(ctx, y, y + h, obstacles)) {
    if (b - a < w) continue;
    const x = Math.min(Math.max(ctx.W / 2 - w / 2, a), b - w);
    const d = Math.abs(x + w / 2 - ctx.W / 2);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}

/* Scan horizontal bands for the cleanest edge-anchored slot (used by #sonar and #flasher so
   neither ever overlaps the PiP close-up circle, docks, or action buttons on narrow screens). */
export function scanEdgeSlot(ctx, w, h, obstacles, { preferRight = true, yMin = null, yMax = null, step = 14 } = {}) {
  const top = Math.max(ctx.pad, yMin != null ? yMin : ctx.pad);
  const bot = Math.min(ctx.H - ctx.pad - h, yMax != null ? yMax - h : ctx.H - ctx.pad - h);
  for (let y = top; y <= bot; y += step) {
    const stretches = gaps(ctx, y, y + h, obstacles).filter(([a, b]) => b - a >= w);
    if (!stretches.length) continue;
    if (preferRight) {
      const [a, b] = stretches[stretches.length - 1];
      return { x: Math.max(a, b - w), y };
    }
    const [a] = stretches[0];
    return { x: a, y };
  }
  return null;
}

export function createLayout() {
  const pieces = [];
  const L = { pieces };
  L.add = (p) => { pieces.push({ cur: -1, badT: 0, betterT: 0, ...p }); return p; };

  L.solve = (dt, ctx) => {
    const taken = ctx.taken.slice();
    // the order pieces claim their places in: the lower the rank, the earlier it chooses
    const order = pieces.every((p) => !p.rank) ? pieces : [...pieces].sort((a, b) => (a.rank ? a.rank() : 0) - (b.rank ? b.rank() : 0));
    const inside = (r) => r.x >= ctx.pad - 0.5 && r.y >= ctx.pad - 0.5 && r.r <= ctx.W - ctx.pad + 0.5 && r.b <= ctx.H - ctx.pad + 0.5;
    const mobileCrowded = ctx.W <= 760 || ctx.H <= 500 || taken.some((r) => r.id === 'mobleft' || r.id === 'br');
    const bottomCritical = new Set(['fight', 'fishbar', 'bc', 'br']);
    const gapFor = (id, kind) => {
      if (!mobileCrowded) return kind === 'crit' ? 6 : kind === 'soft' ? 0 : 5;
      if (bottomCritical.has(id)) return kind === 'soft' ? 1 : 8;
      return kind === 'crit' ? 7 : kind === 'soft' ? 0 : 6;
    };
    for (const p of order) {
      const el = p.el;
      if ((p.when && !p.when()) || el.classList.contains('hidden') || !el.isConnected || getComputedStyle(el).display === 'none') { p.cur = -1; p.rect = null; continue; }
      if (p.fit) p.fit(ctx, el, taken);
      const w = el.offsetWidth, h = el.offsetHeight;
      if (w < 2 || h < 2) { p.rect = null; continue; }
      const manualPos = p.manual ? p.manual(ctx, el, taken) : null;
      const manualRect = manualPos ? (() => {
        const x = Math.min(Math.max(manualPos.x, ctx.pad), Math.max(ctx.pad, ctx.W - ctx.pad - w));
        const y = Math.min(Math.max(manualPos.y, ctx.pad), Math.max(ctx.pad, ctx.H - ctx.pad - h));
        const r = rect(x, y, w, h);
        r.id = el.id;
        return r;
      })() : null;
      const cand = p.places.map((f) => {
        const q = f(ctx, w, h, taken);
        if (!q) return null;
        const r = rect(q.x, q.y, w, h);
        r.id = el.id;
        return r;
      });
      const hard = (r) => r && inside(r) && !hitsAny(r, taken, gapFor(r.id, 'taken')) && !hitsAny(r, ctx.crit, gapFor(r.id, 'crit'));
      const clean = (r) => hard(r) && !hitsAny(r, ctx.soft, gapFor(r.id, 'soft'));
      if (manualRect && hard(manualRect)) {
        p.cur = -1;
        p.badT = p.betterT = 0;
        p.cands = cand.map((r) => (r ? [Math.round(r.x), Math.round(r.y), Math.round(r.r - r.x), Math.round(r.b - r.y)] : null));
        p.rect = manualRect;
        el.classList.toggle('ghost', hitsAny(manualRect, ctx.crit, 0) || hitsAny(manualRect, ctx.soft, 0));
        manualRect.id = p.el.id;
        if (Math.abs((p.x ?? -1e4) - manualRect.x) > 0.5 || Math.abs((p.y ?? -1e4) - manualRect.y) > 0.5) {
          el.style.left = `${Math.round(manualRect.x)}px`; el.style.top = `${Math.round(manualRect.y)}px`;
          p.x = manualRect.x; p.y = manualRect.y;
        }
        taken.push(manualRect);
        continue;
      }
      // nothing clear anywhere: strongly penalize covering PiP/target (crit) or fixed docks (taken)
      const cost = (r) => {
        if (!r) return Infinity;
        const out = Math.max(0, ctx.pad - r.x) + Math.max(0, ctx.pad - r.y) + Math.max(0, r.r - (ctx.W - ctx.pad)) + Math.max(0, r.b - (ctx.H - ctx.pad));
        const area = (b, k) => { const o = Math.max(0, Math.min(r.r, b.r) - Math.max(r.x, b.x)) * Math.max(0, Math.min(r.b, b.b) - Math.max(r.y, b.y)); return o * k; };
        const kCrit = mobileCrowded && bottomCritical.has(r.id) ? 10 : 8;
        const kTaken = mobileCrowded && bottomCritical.has(r.id) ? 6 : 4;
        const kSoft = mobileCrowded && bottomCritical.has(r.id) ? 2 : 1;
        return out * 5000 + ctx.crit.reduce((a, b) => a + area(b, kCrit), 0) + taken.reduce((a, b) => a + area(b, kTaken), 0) + ctx.soft.reduce((a, b) => a + area(b, kSoft), 0);
      };
      let best = cand.findIndex(clean);
      if (best < 0) best = cand.findIndex(hard);
      if (best < 0) { let bc = Infinity; cand.forEach((r, k) => { const v = cost(r); if (v < bc) { bc = v; best = k; } }); }
      p.why = { clean: cand.map((r) => (r ? clean(r) : null)), hard: cand.map((r) => (r ? hard(r) : null)), costs: cand.map((r) => (r ? Math.round(cost(r)) : null)) };
      if (p.cur < 0 || !cand[p.cur]) { p.cur = best; p.badT = p.betterT = 0; }
      else if (best >= 0 && best !== p.cur) {
        if (!hard(cand[p.cur])) {               // the fish or PiP is under it: get out of the way at once
          p.betterT = 0; p.badT = 0; p.cur = best;
        } else if (best < p.cur) {              // a better place is free: go back once it stays free
          p.badT = 0; p.betterT += dt;
          if (p.betterT > 0.6) { p.cur = best; p.betterT = 0; }
        } else { p.badT = p.betterT = 0; }
      } else { p.badT = p.betterT = 0; }
      if (p.cur < 0) p.cur = 0;
      p.cands = cand.map((r) => (r ? [Math.round(r.x), Math.round(r.y), Math.round(r.r - r.x), Math.round(r.b - r.y), Math.round(cost(r))] : null));
      let r = cand[p.cur] || cand.find(Boolean) || rect(Math.max(ctx.pad, (ctx.W - w) / 2), ctx.H - ctx.pad - h, w, h);
      if (!inside(r)) {
        const x = Math.min(Math.max(r.x, ctx.pad), Math.max(ctx.pad, ctx.W - ctx.pad - w));
        const y = Math.min(Math.max(r.y, ctx.pad), Math.max(ctx.pad, ctx.H - ctx.pad - h));
        r = rect(x, y, w, h);
      }
      p.rect = r;
      el.classList.toggle('ghost', hitsAny(r, ctx.crit, 0));
      r.id = p.el.id;
      if (Math.abs((p.x ?? -1e4) - r.x) > 0.5 || Math.abs((p.y ?? -1e4) - r.y) > 0.5) {
        el.style.left = `${Math.round(r.x)}px`; el.style.top = `${Math.round(r.y)}px`;
        p.x = r.x; p.y = r.y;
      }
      taken.push(r);
    }
    return taken;
  };
  return L;
}
