/* The landing net (抄网), built like the real thing and posed by two points.

   Head: a teardrop hoop of anodised tube with a rubber rim strip, joined to the handle by a
   moulded yoke with a hinge pin; the head is bent up a little from the handle so the hoop
   lies flatter than the pole. Handle: three telescoping carbon sections with locking collars,
   an EVA grip and an end cap; the sections slide out to whatever length the reach needs.
   Bag: a knotless rubber mesh that hangs from the rim. Every frame it is rebuilt from the
   rim: it hangs along gravity in air, floats back and up in water, sways, and stretches round
   a fish lying in it (a capsule push-out), so the fish never pokes through the mesh.

   Frame: the root sits at the yoke; +z runs up the handle toward the hand; the head lies
   along -z. pose(grip, hoop) places it; update(dt, t, opts) moves the bag. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const UP = new THREE.Vector3(0, 1, 0);
const T = Array.from({ length: 12 }, () => new THREE.Vector3());
const Q = new THREE.Quaternion(), M = new THREE.Matrix4();

function meshTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  // diamond knotless mesh: two families of slightly wavy strands, rounded, with a lighter core
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, col] of [[9, 'rgba(12,18,14,1)'], [4.6, 'rgba(58,74,64,1)']]) {
    g.lineWidth = w; g.strokeStyle = col;
    for (let k = -256; k <= 512; k += 64) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke();
      g.beginPath(); g.moveTo(k, 256); g.lineTo(k + 256, 0); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* a flat outline with rounded edges, centred on z (the net's own copy) */
function shapeSlabNet(shape, depth, mat, bevel = 0.003) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 16 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true;
  return m;
}

function evaTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#26282a'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`; g.fillRect(Math.random() * 64, Math.random() * 64, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 6); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createLandingNet({ hoopW = 0.6, hoopL = 0.62, depth = 0.58, maxReach = 4.2 } = {}) {
  const root = new THREE.Group();
  const head = new THREE.Group();
  const BEND = 0.32;
  head.rotation.x = BEND;
  root.add(head);
  const mats = {
    frame: new THREE.MeshStandardMaterial({ color: 0x2b302e, metalness: 0.7, roughness: 0.38 }),
    rim: new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.7 }),
    yoke: new THREE.MeshPhysicalMaterial({ color: 0x121416, roughness: 0.45, clearcoat: 0.3 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x17191b, roughness: 0.32, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
    collar: new THREE.MeshStandardMaterial({ color: 0x8c6a2a, metalness: 0.9, roughness: 0.35 }),
    eva: new THREE.MeshStandardMaterial({ map: evaTexture(), roughness: 0.92 }),
    bag: new THREE.MeshStandardMaterial({ map: meshTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 })
  };
  mats.bag.map.repeat.set(7, 4);

  /* hoop: θ = 0 at the yoke, π at the front; narrow at the yoke, round in front */
  const N = 64;
  const rim = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const f = Math.pow(Math.abs(Math.sin(th / 2)), 0.42);
    rim.push(new THREE.Vector3((hoopW / 2) * Math.sin(th) * f, 0, -(hoopL / 2) * (1 - Math.cos(th)) - 0.03));
  }
  const curve = new THREE.CatmullRomCurve3(rim, true, 'centripetal');
  const hoop = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, 0.0062, 10, true), mats.frame);
  // the rubber strip the bag hangs from: a moulded band round the hoop's underside
  const strip = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, 0.0068, 6, true), mats.rim);
  strip.scale.set(1.0, 0.62, 1.0);
  strip.position.y = -0.0048;
  head.add(hoop, strip);
  const centre = new THREE.Vector3(0, 0, -hoopL / 2 - 0.03);

  /* yoke: the moulded head the hoop's nose clamps into and the handle screws into, with a hinge
     pin across it — the hoop's two arms enter the front, the handle's spigot the back */
  {
    const yk = new THREE.Shape();
    yk.moveTo(-0.013, -0.030); yk.lineTo(0.013, -0.030);
    yk.bezierCurveTo(0.017, -0.022, 0.018, 0.004, 0.014, 0.026);
    yk.lineTo(0.0115, 0.034); yk.lineTo(-0.0115, 0.034);
    yk.lineTo(-0.014, 0.026);
    yk.bezierCurveTo(-0.018, 0.004, -0.017, -0.022, -0.013, -0.030);
    const m = shapeSlabNet(yk, 0.024, mats.yoke, 0.0035);
    m.rotation.y = Math.PI / 2; root.add(m);
    // the clamp collar round the hoop's nose
    const cl = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0042, 8, 20), mats.yoke);
    cl.position.set(0, 0, -0.031); root.add(cl);
    // the hinge: a pin across, two cheeks, and the stainless screw that locks the head
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.036, 12), mats.collar);
    pin.rotation.z = Math.PI / 2; pin.position.set(0, 0.002, -0.012); root.add(pin);
    for (const sd of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.0042, 14), mats.yoke);
      cheek.rotation.z = Math.PI / 2; cheek.position.set(sd * 0.0125, 0.002, -0.012); root.add(cheek);
    }
    // the locking collar where the handle enters the head
    const lc = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0175, 0.028, 18), mats.collar);
    lc.rotation.x = Math.PI / 2; lc.position.z = 0.03; root.add(lc);
  }

  /* handle: three telescoping sections along +z with locking collars over the joints; the
     collars are wider than either tube so they cover the step, and each carries a clamp screw */
  const unit = new THREE.CylinderGeometry(1, 1, 1, 20, 1); unit.rotateX(Math.PI / 2); unit.translate(0, 0, 0.5);
  const R_SECT = [0.0112, 0.0132, 0.0152];
  const sections = R_SECT.map((r) => { const m = new THREE.Mesh(unit, mats.carbon); m.scale.set(r, r, 1); root.add(m); return m; });
  const collars = [1, 2].map((i) => {
    const c = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R_SECT[i] + 0.0032, R_SECT[i] + 0.0036, 0.046, 22), mats.collar);
    body.rotation.x = Math.PI / 2; c.add(body);
    // the collar's mouth flares over the thin tube so there is no step to see into
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(R_SECT[i - 1] + 0.0042, R_SECT[i] + 0.0032, 0.007, 22), mats.collar);
    mouth.rotation.x = -Math.PI / 2; mouth.position.z = -0.0265; c.add(mouth);
    // the clamp lever
    const lever = new THREE.Mesh(new RoundedBoxGeometry(0.009, 0.0042, 0.014, 2, 0.0014), mats.frame);
    lever.position.set(R_SECT[i] + 0.0055, 0, 0.004); c.add(lever);
    root.add(c); return c;
  });
  const grip = new THREE.Mesh(unit, mats.eva); grip.scale.set(0.0205, 0.0205, 1); root.add(grip);
  const capl = new THREE.Mesh(new THREE.CylinderGeometry(0.0212, 0.0206, 0.016, 18), mats.yoke);
  capl.rotation.x = Math.PI / 2; root.add(capl);
  const capD = new THREE.Mesh(new THREE.SphereGeometry(0.0208, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.yoke);
  capD.rotation.x = Math.PI / 2; root.add(capD);

  function setLength(L) {
    L = THREE.MathUtils.clamp(L, 0.9, maxReach);
    // the visible length of each tube: roughly a third of the pole each, the thick one at the hand
    // the last collar stays clear of the grip, so a short net never has the grip over its joint
    const j1 = Math.min(0.028 + (L - 0.075) * 0.30, L - 0.62), j2 = Math.min(0.028 + (L - 0.075) * 0.64, L - 0.47);
    const seg = [[0.024, j1 + 0.024], [j1 - 0.024, j2 + 0.024], [j2 - 0.024, L]];
    sections.forEach((m, i) => {
      const [a, b] = seg[i];
      m.position.z = a; m.scale.set(R_SECT[i], R_SECT[i], Math.max(0.05, b - a));
    });
    collars[0].position.z = j1; collars[1].position.z = j2;
    grip.position.z = L - 0.40; grip.scale.set(0.0205, 0.0205, 0.38);
    capl.position.z = L - 0.008; capD.position.z = L + 0.0002;
    net.length = L;
  }

  /* bag: rings from the rim down to the bottom, rebuilt every frame */
  const R = 16, S = N;
  const pos = new Float32Array((R + 1) * (S + 1) * 3), uv = new Float32Array((R + 1) * (S + 1) * 2);
  const idx = [];
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const k = i * (S + 1) + j; uv[k * 2] = j / S; uv[k * 2 + 1] = 1 - i / R; }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const bagGeo = new THREE.BufferGeometry();
  bagGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bagGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  bagGeo.setIndex(idx);
  const bag = new THREE.Mesh(bagGeo, mats.bag);
  bag.frustumCulled = false;
  head.add(bag);

  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const net = {
    group: root, head, length: 2, centre, maxReach,
    /* place the net so the hoop's centre is at `hoopW` and the handle runs to the hand at
       `gripW` (the hand ~18 cm from the butt) */
    pose(gripW, hoopWp) {
      const p = T[0].copy(hoopWp);
      for (let it = 0; it < 3; it++) {
        const z = T[1].subVectors(gripW, p).normalize();
        let x = T[2].crossVectors(UP, z);
        if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
        x.normalize();
        const y = T[3].crossVectors(z, x);
        M.makeBasis(x, y, z); root.quaternion.setFromRotationMatrix(M);
        // where the hoop's centre lands with the root here; shift the root to put it on target
        root.position.copy(p); root.updateMatrixWorld(true);
        const c = head.localToWorld(T[4].copy(centre));
        p.add(T[5].subVectors(hoopWp, c));
      }
      root.position.copy(p); root.updateMatrixWorld(true);
      setLength(gripW.distanceTo(p) + 0.18);
    },
    /* wet: 0 in air .. 1 under water; load: { head, tail, r } in world space or null */
    update(dt, t, { wet = 0, load = null, sway = 1 } = {}) {
      head.updateMatrixWorld(true);
      // gravity and the water's drift in the head's own frame
      Q.copy(head.getWorldQuaternion(Q)).invert();
      const g = T[6].set(0, -1, 0).applyQuaternion(Q);
      const back = T[7].set(0, 0.35, 1).normalize();                 // toward the yoke and up
      const dir = T[8].copy(g).multiplyScalar(1 - wet * 0.55).addScaledVector(back, wet * 0.55).normalize();
      // a bag with a fish in it hangs deeper, and deepest right under the fish: the mesh is not
      // a fixed cone, it takes the shape of what it carries
      let la = null, lb = null, lr = 0, sag = 1, lmid = null;
      if (load) {
        la = head.worldToLocal(T[9].copy(load.head));
        lb = head.worldToLocal(T[10].copy(load.tail));
        lr = load.r;
        sag = 1 + Math.min(0.55, lr * 4.5) * (1 - wet * 0.5);
        lmid = new THREE.Vector3().copy(la).lerp(lb, 0.5);
      }
      const dep = depth * (1 - wet * 0.3) * sag;
      const ab = T[11];
      for (let i = 0; i <= R; i++) {
        const v = i / R;
        const rad = 1 - Math.pow(v, 2.0) * 0.97;
        const down0 = Math.sin(v * Math.PI / 2) * dep;
        for (let j = 0; j <= S; j++) {
          const rp = rim[j % S];
          let down = down0;
          if (lmid) {
            // the pocket: the mesh right under the fish is drawn further down than the rest
            const bx = centre.x + (rp.x - centre.x) * rad, bz = centre.z + (rp.z - centre.z) * rad;
            const d2 = (bx - lmid.x) ** 2 + (bz - lmid.z) ** 2;
            down = down0 * (1 + 0.22 * Math.exp(-d2 / 0.02) * v);
          }
          let x = centre.x + (rp.x - centre.x) * rad + dir.x * down;
          let y = rp.y * rad + dir.y * down;
          let z = centre.z + (rp.z - centre.z) * rad + dir.z * down;
          // pleats: the fabric hangs in soft vertical folds that deepen toward the bottom, with
          // a slow sway riding over them
          const ph = j * Math.PI * 2 * 8 / S;
          const pleat = Math.cos(ph) * 0.075 * Math.pow(v, 1.25) + Math.cos(ph * 2 + 1.1) * 0.022 * v;
          const dx0 = x - centre.x, dz0 = z - centre.z;
          x = centre.x + dx0 * (1 + pleat);
          z = centre.z + dz0 * (1 + pleat);
          const sw = Math.sin(t * 1.7 + j * 0.2) * 0.012 * v * sway;
          x += sw + dx0 * 0.02 * Math.sin(ph) * v;
          z += Math.cos(t * 1.3 + j * 0.15) * 0.008 * v * sway;
          if (la) {
            // push the mesh out of the fish's capsule
            ab.subVectors(lb, la);
            const L2 = ab.lengthSq() || 1;
            const s = THREE.MathUtils.clamp(((x - la.x) * ab.x + (y - la.y) * ab.y + (z - la.z) * ab.z) / L2, 0, 1);
            const cx = la.x + ab.x * s, cy = la.y + ab.y * s, cz = la.z + ab.z * s;
            const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz);
            // the fish's girth along its length, plus the mesh's own thickness: no fin through it
            const rr = lr * (1 - Math.pow(Math.abs(s * 2 - 1), 3) * 0.6) + 0.011;
            if (d < rr && d > 1e-5) { const k = rr / d; x = cx + dx * k; y = cy + dy * k; z = cz + dz * k; }
          }
          const o = (i * (S + 1) + j) * 3;
          pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
        }
      }
      bagGeo.attributes.position.needsUpdate = true;
      bagGeo.computeVertexNormals();
    },
    /* the lowest point of the bag in world space (drips, the fish's resting place) */
    bottom(out = new THREE.Vector3()) {
      const o = (R * (S + 1)) * 3;
      return head.localToWorld(out.set(pos[o], pos[o + 1], pos[o + 2]));
    },
    /* a point inside the bag at fraction v of its depth */
    inside(v, out = new THREE.Vector3()) {
      const i = Math.round(v * R), o0 = (i * (S + 1)) * 3, o1 = (i * (S + 1) + S / 2) * 3;
      out.set((pos[o0] + pos[o1]) / 2, (pos[o0 + 1] + pos[o1 + 1]) / 2, (pos[o0 + 2] + pos[o1 + 2]) / 2);
      return head.localToWorld(out);
    },
    /* the hoop's long axis (yoke → front) in world space */
    axis(out = new THREE.Vector3()) { return out.set(0, 0, -1).transformDirection(head.matrixWorld); }
  };
  setLength(2);
  net.update(0, 0);
  return net;
}
