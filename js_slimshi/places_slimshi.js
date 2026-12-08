/* Larger built things: the pavilion, the arch bridge, garden walls, bamboo, the ditch
   and its street, the fence, the boat and the lighthouse. */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex, pbr, seeded, clamp, lerp } from './core_slimshi.js';
import { woodMat, metal, plastic, shadowed, lantern, streetLamp, sign, bakeStatic } from './props_slimshi.js';
import { rockGeometry, rockMaterial, foliageMaterial, bladeClump, scatterInstances } from './nature_slimshi.js';
import { wetRock } from './scan_slimshi.js';
import { applyCustomMap, customNormalTex, customCutoutAlphaTex } from './customtex_slimshi.js';

function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  return t;
}

function applyLinearNormal(mat, stem, repeat = [1, 1], scale = 1.0) {
  const nm = customNormalTex(stem, { repeat });
  if (!nm || !mat) return mat;
  mat.normalMap = nm;
  if (mat.normalScale) mat.normalScale.set(scale, scale);
  else mat.normalScale = new THREE.Vector2(scale, scale);
  mat.needsUpdate = true;
  return mat;
}

/* ---------- garden pieces ---------- */

const tileTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3a3e40'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, '#2a2d2f'); gr.addColorStop(0.5, '#4a4f52'); gr.addColorStop(1, '#25282a');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 3);
}, [6, 3]);

/* A square pavilion (亭) with a concave roof and lifted corners. */
export function pavilion({ size = 4.2, height = 2.7 } = {}) {
  const g = new THREE.Group();
  const stone = pbr('rock', { repeat: 0.6, color: 0xc8c2b6, roughness: 0.9 });
  const base = shadowed(new THREE.Mesh(new RoundedBoxGeometry(size + 0.8, 0.5, size + 0.8, 2, 0.04), stone));
  base.position.y = 0.25;
  g.add(base);
  const red = new THREE.MeshStandardMaterial({ color: 0x8e2a1e, roughness: 0.55 });
  const green = new THREE.MeshStandardMaterial({ color: 0x2f5a4e, roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a050, metalness: 0.9, roughness: 0.3 });
  const half = size / 2 - 0.2;
  for (const x of [-half, half]) for (const z of [-half, half]) {
    const col = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, height, 16), red));
    col.position.set(x, 0.5 + height / 2, z);
    g.add(col);
    const plinth = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 16), stone));
    plinth.position.set(x, 0.58, z);
    g.add(plinth);
  }
  // painted beams under the eaves
  for (const [x, z, rx] of [[0, -half, 0], [0, half, 0], [-half, 0, 1], [half, 0, 1]]) {
    const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(size - 0.2, 0.24, 0.18), green));
    b.position.set(x, 0.5 + height - 0.1, z); b.rotation.y = rx * Math.PI / 2;
    g.add(b);
    const b2 = shadowed(new THREE.Mesh(new THREE.BoxGeometry(size - 0.3, 0.1, 0.2), red));
    b2.position.set(x, 0.5 + height - 0.32, z); b2.rotation.y = rx * Math.PI / 2;
    g.add(b2);
  }
  // benches between the columns (美人靠)
  for (const [x, z, r] of [[0, half, 0], [-half, 0, 1], [half, 0, 1]]) {
    const seat = shadowed(new THREE.Mesh(new THREE.BoxGeometry(size - 0.8, 0.08, 0.4), red));
    seat.position.set(x, 0.95, z); seat.rotation.y = r * Math.PI / 2;
    g.add(seat);
  }
  // roof: a square grid lifted into a concave pyramid, corners flicked up
  const R = size / 2 + 0.95, Hr = 1.7, N = 40;
  const geo = new THREE.PlaneGeometry(2, 2, N, N);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getZ(i);
    const d = Math.max(Math.abs(u), Math.abs(v));
    const corner = Math.pow(Math.abs(u * v), 3.5);
    const y = Hr * Math.pow(1 - d, 1.8) + corner * 0.75 * Math.pow(d, 6);
    p.setXYZ(i, u * R * (1 + corner * 0.08), y, v * R * (1 + corner * 0.08));
  }
  geo.computeVertexNormals();
  const roofMat = new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.7, side: THREE.DoubleSide, metalness: 0.1 });
  applyLinearNormal(roofMat, 'arch_clay_roof_tiles_normal_map', [6, 3], 0.95);
  const roof = shadowed(new THREE.Mesh(geo, roofMat));
  roof.position.y = 0.5 + height + 0.05;
  g.add(roof);
  // ridges down the four diagonals
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const d = k / 12;
      const corner = Math.pow(d * d, 3.5);
      pts.push(new THREE.Vector3(sx * d * R * (1 + corner * 0.08), 0.06 + Hr * Math.pow(1 - d, 1.8) + corner * 0.75 * Math.pow(d, 6), sz * d * R * (1 + corner * 0.08)));
    }
    const ridge = shadowed(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0x2c2f31, roughness: 0.6 })));
    ridge.position.y = roof.position.y;
    g.add(ridge);
  }
  const fin = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), gold));
  fin.scale.y = 1.6; fin.position.y = roof.position.y + Hr + 0.2;
  const fin2 = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.4, 8), gold));
  fin2.position.y = roof.position.y + Hr + 0.5;
  g.add(fin, fin2);
  // lanterns hang from two eaves
  const lamps = [];
  for (const x of [-half - 0.6, half + 0.6]) {
    const l = lantern(); l.position.set(x, 0.5 + height - 0.4, -half - 0.6);
    g.add(l); lamps.push(l);
  }
  g.userData.lamps = lamps;
  return bakeStatic(g);
}

/* A stone arch bridge spanning `span` metres. */
export function archBridge({ span = 7, width = 2.2, rise = 2.2 } = {}) {
  const g = new THREE.Group();
  const sh = new THREE.Shape();
  const half = span / 2;
  sh.moveTo(-half - 1.2, -1.5);
  sh.lineTo(-half - 1.2, 0.3);
  sh.quadraticCurveTo(0, rise * 1.6, half + 1.2, 0.3);
  sh.lineTo(half + 1.2, -1.5);
  sh.lineTo(half * 0.86, -1.5);
  sh.absarc(0, -1.5, half * 0.86, 0, Math.PI, false);
  sh.lineTo(-half - 1.2, -1.5);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: false, curveSegments: 28 });
  geo.translate(0, 0, -width / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
  const stone = pbr('rock', { repeat: 1, color: 0xd2cdc2, roughness: 0.9 });
  g.add(shadowed(new THREE.Mesh(geo, stone)));
  // low parapets
  const pts = [];
  for (let k = 0; k <= 20; k++) {
    const t = k / 20, x = lerp(-half - 1.1, half + 1.1, t);
    const y = 0.3 + (1 - Math.pow((x / (half + 1.2)), 2)) * (rise * 0.8 - 0.3) + 0.3;
    pts.push(new THREE.Vector3(x, y, 0));
  }
  for (const s of [-1, 1]) {
    const rail = shadowed(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.1, 6), stone));
    rail.position.z = s * (width / 2 - 0.1);
    g.add(rail);
    for (let k = 1; k < 20; k += 3) {
      const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.16), stone));
      post.position.set(pts[k].x, pts[k].y - 0.05, s * (width / 2 - 0.1));
      g.add(post);
    }
  }
  return bakeStatic(g);
}

/* White garden wall with a dark tiled cap (白墙黛瓦). */
export function gardenWall(length = 20, height = 2.6) {
  const g = new THREE.Group();
  const plaster = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.95, map: tex('concrete_albedo_slimshi.jpg', { repeat: 1 }) });
  const wall = shadowed(new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.35), plaster));
  wall.position.y = height / 2;
  const capGeo = new THREE.CylinderGeometry(0.4, 0.4, length + 0.3, 3, 1);
  capGeo.rotateZ(Math.PI / 2);
  const cap = shadowed(new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.7 })));
  cap.scale.set(1, 0.55, 1); cap.position.y = height + 0.12;
  cap.rotation.x = Math.PI / 6;
  g.add(wall, cap);
  return g;
}

/* A two-storey village house (农村自建房), the kind that owns a fish pond out the back:
   rendered walls over a tiled skirt, a gable roof of grey pantiles with a ridge and a deep
   eave, windows set in frames with sills and reflective glass, a double door under a little
   porch roof with red couplets, a downpipe, an air conditioner, and grime where the rain runs.
   Front faces +z; the base sits at y = 0. */
export function farmhouse({ w = 13, d = 8, storey = 3.1, floors = 2 } = {}) {
  const g = new THREE.Group();
  const H = storey * floors;
  // render: off-white with rain streaks down from every sill and the eave
  const renderMap = canvasTex(1024, 512, (x, W, Hh) => {
    x.fillStyle = '#e4ded2'; x.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(90,80,60,${Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * Hh, 2, 2); }
    for (let i = 0; i < 26; i++) {
      const sx = Math.random() * W, sy = Math.random() * 30, L = 30 + Math.random() * 140;
      const gr = x.createLinearGradient(sx, sy, sx, sy + L);
      gr.addColorStop(0, 'rgba(70,62,48,0.12)'); gr.addColorStop(1, 'rgba(70,62,48,0)');
      x.fillStyle = gr; x.fillRect(sx, sy, 1 + Math.random() * 4, L);
    }
    const gr = x.createLinearGradient(0, Hh * 0.8, 0, Hh);       // splash dirt at the foot
    gr.addColorStop(0, 'rgba(80,70,50,0)'); gr.addColorStop(1, 'rgba(80,70,50,0.35)');
    x.fillStyle = gr; x.fillRect(0, Hh * 0.8, W, Hh * 0.2);
  }, [1, 1]);
  const skirtMap = canvasTex(256, 64, (x, W, Hh) => {
    x.fillStyle = '#9c8e7c'; x.fillRect(0, 0, W, Hh);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
      const v = 120 + Math.random() * 40;
      x.fillStyle = `rgb(${v + 20},${v + 8},${v - 10})`;
      x.fillRect(c * 32 + (r % 2) * 16 + 1, r * 16 + 1, 30, 14);
    }
  }, [w / 2, 1]);
  const wallM = new THREE.MeshStandardMaterial({ map: renderMap, roughness: 0.92 });
  const skirtM = new THREE.MeshStandardMaterial({ map: skirtMap, roughness: 0.8 });
  const trimM = new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.85 });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x8a8f92, roughness: 0.45, metalness: 0.6 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x141c22, roughness: 0.12, metalness: 0, clearcoat: 0.6, envMapIntensity: 0.6 });
  const body = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallM));
  body.position.y = H / 2; g.add(body);
  const skirt = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.9, d + 0.06), skirtM));
  skirt.position.y = 0.45; g.add(skirt);
  // a floor band between the storeys
  for (let f = 1; f < floors; f++) {
    const band = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), trimM));
    band.position.y = f * storey; g.add(band);
  }
  // windows: a recess (dark glass set 8 cm back), a frame that stands proud, a sill
  const win = (x, y, z, ww, hh, face) => {
    const grp = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), glassM); glass.position.z = -0.02; grp.add(glass);
    const t = 0.07;
    for (const [fx, fy, fw, fh] of [[0, hh / 2, ww + t * 2, t], [0, -hh / 2, ww + t * 2, t], [-ww / 2, 0, t, hh], [ww / 2, 0, t, hh], [0, 0, 0.04, hh]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.1), frameM); b.position.set(fx, fy, 0.03); grp.add(b);
    }
    const sill = shadowed(new THREE.Mesh(new THREE.BoxGeometry(ww + 0.3, 0.07, 0.22), trimM)); sill.position.set(0, -hh / 2 - 0.08, 0.1); grp.add(sill);
    const lintel = shadowed(new THREE.Mesh(new THREE.BoxGeometry(ww + 0.3, 0.12, 0.12), trimM)); lintel.position.set(0, hh / 2 + 0.1, 0.05); grp.add(lintel);
    grp.position.set(x, y, z); grp.rotation.y = face;
    g.add(grp);
  };
  for (let f = 0; f < floors; f++) {
    const y = f * storey + 1.55;
    for (const x of f === 0 ? [-4.2, 3.6] : [-4.2, 0, 4.2]) win(x, y, d / 2 + 0.01, 1.6, 1.3, 0);
    for (const x of [-3.5, 3.5]) win(x, y, -d / 2 - 0.01, 1.2, 1.1, Math.PI);
    win(w / 2 + 0.01, y, 0, 1.0, 1.1, Math.PI / 2);
  }
  // the front door: double leaves of dark red, a frame, a step, couplets either side
  {
    const doorM = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg'), color: 0x7a2a20, roughness: 0.6 });
    for (const sx of [-0.52, 0.52]) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.25, 0.08), doorM); leaf.position.set(-0.6 + sx, 1.15, d / 2 + 0.02); g.add(leaf);
      const knob = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14), metal(0xb08a40, 0.4)); knob.position.set(-0.6 + sx * 0.25, 1.2, d / 2 + 0.08); g.add(knob);
    }
    for (const [fx, fy, fw, fh] of [[-0.6, 2.33, 2.3, 0.14], [-1.73, 1.15, 0.14, 2.4], [0.53, 1.15, 0.14, 2.4]]) {
      const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.14), trimM)); b.position.set(fx, fy, d / 2 + 0.04); g.add(b);
    }
    const step = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.9), skirtM)); step.position.set(-0.6, 0.08, d / 2 + 0.45); g.add(step);
    const couplet = canvasTex(64, 256, (x, W, Hh) => {
      x.fillStyle = '#b8231c'; x.fillRect(0, 0, W, Hh);
      x.fillStyle = '#e8c060'; x.font = '700 40px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'center';
      ['年', '年', '有', '余'].forEach((ch, i) => x.fillText(ch, W / 2, 48 + i * 58));
    });
    const cm = new THREE.MeshStandardMaterial({ map: couplet, roughness: 0.8 });
    for (const sx of [-2.0, 0.8]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.6), cm); c.position.set(sx, 1.35, d / 2 + 0.02); g.add(c); }
    // a porch roof on brackets over the door
    const porch = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 1.2), new THREE.MeshStandardMaterial({ map: tileTex(), color: 0x6a6e70, roughness: 0.7 })));
    porch.position.set(-0.6, 2.85, d / 2 + 0.6); porch.rotation.x = 0.18; g.add(porch);
  }
  // the roof: pantiles as a rippled sheet along each slope, a ridge, a deep eave and gables
  {
    const rise = 2.3, over = 0.6, half = d / 2 + over, len = w + over * 2;
    const slopeL = Math.hypot(half, rise);
    const roofTex = tileTex(); roofTex.repeat.set(len / 1.6, slopeL / 1.2);
    const roofM = new THREE.MeshStandardMaterial({ map: roofTex, color: 0x8a8e90, roughness: 0.72, side: THREE.DoubleSide });
    applyLinearNormal(roofM, 'arch_clay_roof_tiles_normal_map', [len / 1.6, slopeL / 1.2], 0.95);
    for (const sgn of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(len, slopeL, Math.round(len / 0.22), 4);
      const p = geo.attributes.position;
      // each column of tiles is a channel: a sine across the slope, 0.22 m pitch
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin(p.getX(i) / 0.22 * Math.PI)) * 0.05);
      geo.computeVertexNormals();
      const m = shadowed(new THREE.Mesh(geo, roofM));
      const ang = Math.atan2(rise, half);
      m.rotation.x = -Math.PI / 2 + sgn * ang;
      if (sgn < 0) m.rotation.x = -Math.PI / 2 - ang, m.rotation.z = Math.PI;
      m.position.set(0, H + rise / 2 - 0.05, sgn * half / 2);
      // flip the back slope so it faces outward
      m.rotation.set(sgn > 0 ? -(Math.PI / 2 - ang) : -(Math.PI / 2 - ang), sgn > 0 ? 0 : Math.PI, 0);
      g.add(m);
    }
    const ridge = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, len + 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x4a4e50, roughness: 0.6 })));
    ridge.rotation.z = Math.PI / 2; ridge.position.y = H + rise + 0.02; g.add(ridge);
    // gable ends: triangles of render, with a barge board along the verge
    const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, rise); tri.lineTo(-d / 2, 0);
    for (const sx of [-1, 1]) {
      const gm = shadowed(new THREE.Mesh(new THREE.ShapeGeometry(tri), wallM));
      gm.rotation.y = sx * Math.PI / 2; gm.position.set(sx * w / 2, H, 0); g.add(gm);
    }
    // a fascia under the eave on both long sides, so the roof has a thickness
    for (const sz of [-1, 1]) {
      const fa = shadowed(new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.08), trimM));
      fa.position.set(0, H - 0.08, sz * (d / 2 + over - 0.02)); g.add(fa);
    }
  }
  // downpipe, an air conditioner and a meter box: the house is lived in
  const pipe = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, H, 8), new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.6 })));
  pipe.position.set(w / 2 - 0.25, H / 2, d / 2 + 0.08); g.add(pipe);
  const ac = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.58, 0.32, 2, 0.03), plastic(0xe6e4dc, 0.5)));
  ac.position.set(2.2, storey + 0.4, d / 2 + 0.25); g.add(ac);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.7 }));
  fan.position.set(2.05, storey + 0.4, d / 2 + 0.42); g.add(fan);
  const meter = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.15), metal(0x9aa0a0, 0.5)));
  meter.position.set(-w / 2 + 0.8, 1.6, d / 2 + 0.08); g.add(meter);
  return bakeStatic(g);
}

/* A stand of bamboo: segmented culms with narrow leaves. */
export function bamboo(seed = 1, n = 9) {
  const rng = seeded(seed);
  const g = new THREE.Group();
  const culm = new THREE.MeshStandardMaterial({ color: 0x5a8a3a, roughness: 0.45 });
  const node = new THREE.MeshStandardMaterial({ color: 0x8aa860, roughness: 0.5 });
  const leafMat = foliageMaterial(null, { sway: 0.3, translucency: 0.4, vertexColors: true, roughness: 0.6 });
  const leaves = [];
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * 1.6, z = (rng() - 0.5) * 1.6;
    const H = 5 + rng() * 3.5, lean = (rng() - 0.5) * 0.15;
    const c = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, H, 8), culm));
    c.position.set(x, H / 2, z); c.rotation.z = lean;
    g.add(c);
    for (let k = 1; k < H / 0.45; k++) {
      const nd = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 4, 10), node);
      nd.rotation.x = Math.PI / 2;
      nd.position.set(x - Math.sin(lean) * k * 0.45, k * 0.45, z);
      g.add(nd);
    }
    for (let k = 0; k < 6; k++) leaves.push({ x: x - Math.sin(lean) * H * 0.7, y: H * (0.55 + rng() * 0.45), z, ry: rng() * 6, s: 0.7 + rng() * 0.5, rx: 0.4 + rng() * 0.6 });
  }
  const leafGeo = bladeClump({ seed: seed * 3 + 1, blades: 26, radius: 0.5, hMin: 0.6, hMax: 1.1, wBase: 0.025, lean: 1.4, segs: 4,
    green: [0.28, 0.42, 0.16], tip: [0.42, 0.56, 0.24], dryShare: 0.08 });
  bakeStatic(g);
  g.add(scatterInstances(leafGeo, leafMat.mat, leafMat.depth, leaves));
  return g;
}

/* Rocks with holes and folds for a garden (太湖石), mounted with high-detail wet moss rock
   and waterline wet-sheen darkening. */
export function gardenRock(seed = 1, scale = 1.4) {
  const g = new THREE.Group();
  const baseM = rockMaterial(0xd4d0c6);
  applyCustomMap(baseM, 'map', 'wet_moss_rock_slimshi.jpg', { repeat: [1.5, 1.5] });
  const m = wetRock(baseM, { waterY: 0, wet: 0.34, moss: 0.30 });
  const rng = seeded(seed);
  for (let i = 0; i < 4; i++) {
    const r = shadowed(new THREE.Mesh(rockGeometry(seed * 7 + i, 3), m));
    r.scale.set(0.6 + rng() * 0.5, 0.9 + rng() * 0.9, 0.5 + rng() * 0.4).multiplyScalar(scale);
    r.position.set((rng() - 0.5) * 0.8, i * 0.55 * scale, (rng() - 0.5) * 0.5);
    r.rotation.set(rng(), rng() * 6, rng() * 0.4);
    g.add(r);
  }
  return g;
}

/* ---------- the ditch and its street ---------- */

/* ---------- the city behind the ditch ----------
   Mid-rise blocks, the kind that line a canal in a Chinese city: 6 to 20 storeys, each
   building a stack of boxes with setbacks, a parapet and a stair house on the roof, water
   tanks on legs, air-conditioner boxes under the windows, balconies with railings, a lit
   shopfront strip at street level and lights in a scatter of windows after dark. Facades
   are drawn once per colour; the detail is instanced; everything static is merged. */

const facadeCache = new Map();
/* The bare wall: painted render or small facing tile, a slab line each storey, soft grime.
   The windows are real geometry laid over it (cityBackdrop), so they have depth and glass. */
function facadeMaps(base, kind, seed) {
  const key = base + kind + seed;
  if (facadeCache.has(key)) return facadeCache.get(key);
  const rng = seeded(seed * 31 + 7);
  const W = 512, H = 512, floors = 8, fh = H / floors;
  const tiled = kind === 'office' || rng() < 0.45;
  const day = canvasTex(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    if (tiled) {
      for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 16) {
        const v = (rng() - 0.5) * 0.09;
        g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
        g.fillRect(x, y, 15, 7);
      }
      g.fillStyle = 'rgba(0,0,0,0.1)';
      for (let y = 7; y < H; y += 8) g.fillRect(0, y, W, 1);
      for (let x = 15; x < W; x += 16) g.fillRect(x, 0, 1, H);
    } else {
      for (let i = 0; i < 7000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    }
    for (let i = 0; i < 26; i++) {
      const x = rng() * W, y = rng() * H, r = 30 + rng() * 90;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(62,58,48,0.09)'); gr.addColorStop(1, 'rgba(62,58,48,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let f = 0; f < floors; f++) {
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, f * fh, W, 3);
      g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(0, f * fh + 3, W, 4);
    }
  });
  const out = { day, floors };
  facadeCache.set(key, out);
  return out;
}

/* The street-level strip: roller shutters, glazed shopfronts and a lit sign band over them,
   one tile per 4 m of frontage. */
const shopCache = new Map();
function shopMaps(seed) {
  if (shopCache.has(seed)) return shopCache.get(seed);
  const rng = seeded(seed * 17 + 3);
  const W = 512, H = 256, cols = 4, fw = W / cols;
  const signs = ['#b8432f', '#2f63a8', '#c8912a', '#2f7a52', '#8a3a6a'];
  const day = canvasTex(W, H, (g) => {
    g.fillStyle = '#6a655c'; g.fillRect(0, 0, W, H);
    for (let c = 0; c < cols; c++) {
      const x = c * fw;
      // the sign board over the shop, with blocks standing in for characters
      g.fillStyle = signs[(rng() * signs.length) | 0];
      g.fillRect(x + 3, 6, fw - 6, H * 0.21);
      g.fillStyle = 'rgba(248,246,240,0.88)';
      const nch = 3 + ((rng() * 3) | 0);
      for (let k = 0; k < nch; k++) g.fillRect(x + 14 + k * 22, 13, 15, H * 0.13);
      const open = rng() < 0.62;
      if (open) {
        // glass, a dark interior, a counter and a lit strip inside
        g.fillStyle = '#2b2f31'; g.fillRect(x + 5, H * 0.26, fw - 10, H * 0.70);
        const gl = g.createLinearGradient(x, H * 0.26, x + fw, H);
        gl.addColorStop(0, 'rgba(176,190,196,0.42)'); gl.addColorStop(1, 'rgba(120,136,146,0.22)');
        g.fillStyle = gl; g.fillRect(x + 5, H * 0.26, fw - 10, H * 0.70);
        g.fillStyle = 'rgba(255,238,206,0.5)'; g.fillRect(x + 12, H * 0.33, fw - 24, 6);
        g.fillStyle = '#8a8276'; g.fillRect(x + 5, H * 0.78, fw - 10, H * 0.08);
        g.fillStyle = '#54504a'; g.fillRect(x + fw / 2 - 2, H * 0.26, 4, H * 0.70);
      } else {
        // a shutter down, ribbed, with a stain at the bottom and a handle
        for (let yy = H * 0.26; yy < H * 0.95; yy += 6) {
          g.fillStyle = yy % 12 < 6 ? '#8d8a82' : '#79766f';
          g.fillRect(x + 5, yy, fw - 10, 6);
        }
        g.fillStyle = 'rgba(70,62,48,0.3)'; g.fillRect(x + 5, H * 0.86, fw - 10, H * 0.09);
        g.fillStyle = '#5a5650'; g.fillRect(x + fw / 2 - 10, H * 0.9, 20, 4);
      }
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, H * 0.24, fw, 4);
    }
  });
  const night = canvasTex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (let c = 0; c < cols; c++) {
      const x = c * fw;
      g.fillStyle = 'rgb(255,214,158)'; g.fillRect(x + 3, 6, fw - 6, H * 0.21);
      if (rng() < 0.6) { g.fillStyle = 'rgb(226,236,248)'; g.fillRect(x + 5, H * 0.26, fw - 10, H * 0.70); }
    }
  });
  // an atlas of sign faces: the board in light grey (instances tint it) with a word in white
  const WORDS = ['烟酒副食', '便民超市', '五金建材', '兰州拉面', '大药房', '理发', '水果店', '快递驿站'];
  const signAtlas = canvasTex(1024, 128, (g, W, H) => {
    const cw = W / WORDS.length;
    WORDS.forEach((wd, i) => {
      g.fillStyle = '#8c8c8c'; g.fillRect(i * cw, 0, cw, H);
      g.strokeStyle = '#dcdcdc'; g.lineWidth = 4; g.strokeRect(i * cw + 5, 6, cw - 10, H - 12);
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${Math.min(62, (cw - 16) / wd.length * 1.05) | 0}px "PingFang SC","Microsoft YaHei",sans-serif`;
      g.fillText(wd, i * cw + cw / 2, H / 2 + 2);
    });
  });
  signAtlas.wrapS = signAtlas.wrapT = THREE.ClampToEdgeWrapping;
  signAtlas.userData.words = WORDS.length;
  const out = { day, night, cols, signs: signAtlas };
  shopCache.set(seed, out);
  return out;
}

/* One building: a stack of boxes with setbacks, roof furniture, and an awning over the
   pavement. Pushes its detail transforms into `det` so a whole city is a few draws. */
function buildingMesh(g, det, { w, d, hgt, floorH, kind, mats, rng, x, z, ry, y0 = 0 }) {
  const grp = new THREE.Group();
  grp.position.set(x, y0, z); grp.rotation.y = ry;
  const bays = (len) => Math.max(1, Math.round(len / 3.6));
  // the shopfront storey
  {
    const sh = new THREE.BoxGeometry(w, floorH, d);
    const uv = sh.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      const f = Math.floor(k / 4);
      const horiz = f === 4 || f === 5 ? w : d;
      uv.setXY(k, uv.getX(k) * bays(horiz) / 4, uv.getY(k));
    }
    const m = shadowed(new THREE.Mesh(sh, mats.shop));
    m.position.y = floorH / 2;
    m.userData.windows = true;
    grp.add(m);
  }
  const nSet = hgt > 40 ? 3 : hgt > 24 ? 2 : 1;
  let yBase = floorH, ww = w, dd = d, floorsUsed = 0;
  for (let i = 0; i < nSet; i++) {
    const nf = i === nSet - 1
      ? Math.max(2, Math.round((hgt - yBase) / floorH))
      : Math.max(3, Math.round((hgt - yBase) * (0.45 + rng() * 0.2) / floorH));
    const seg = nf * floorH;
    const box = new THREE.BoxGeometry(ww, seg, dd);
    const uv = box.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      const f = Math.floor(k / 4);                       // 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z
      const horiz = f === 4 || f === 5 ? ww : dd;
      // one bay per 3.6 m across, one storey per floorH up, anchored on a whole storey so
      // the wall tiles seamlessly from one setback to the next
      uv.setXY(k, uv.getX(k) * bays(horiz) / 4, (uv.getY(k) * nf + floorsUsed) / 8);
    }
    const m = shadowed(new THREE.Mesh(box, mats.wall));
    m.position.set(0, yBase + seg / 2, 0);
    m.userData.windows = true;
    grp.add(m);
    // openings on the two long faces, bay by bay and storey by storey: a window in most bays,
    // a balcony in some (flats), an air conditioner hung beside a third of the windows
    {
      const nb = bays(ww), bw = ww / nb;
      // each block has its own window proportions, so neighbours do not match
      const winW = bw * (kind === 'office' ? 0.78 : 0.46 + rng() * 0.14), winH = floorH * (kind === 'office' ? 0.56 : 0.44 + rng() * 0.1);
      const balShare = kind === 'flats' ? 0.15 + rng() * 0.2 : 0;
      // only the face that looks back toward the canal is ever seen (the blocks stand on an
      // arc round the swim, local +z pointing away from it), so only it carries openings
      for (const [face, lz] of [[Math.PI, -dd / 2]]) {
        // a balcony stack runs up a column, the way flats are built
        const balCols = new Set(); for (let c = 0; c < nb; c++) if (rng() < balShare) balCols.add(c);
        for (let f = 0; f < nf; f++) {
          const ly = yBase + f * floorH + floorH * 0.52;
          for (let c = 0; c < nb; c++) {
            const lxl = -ww / 2 + (c + 0.5) * bw;
            const lx = face ? -lxl : lxl;
            const rec = { x, z, ry, lx, lz, ly, face };
            if (balCols.has(c)) {
              det.balconies.push({ ...rec, ly: yBase + f * floorH + 0.08, w: bw * 0.86, laundry: rng() < 0.45 });
              det.windows.push({ ...rec, ly: yBase + f * floorH + floorH * 0.45, w: bw * 0.6, h: floorH * 0.74, lit: rng() });
            } else {
              det.windows.push({ ...rec, w: winW, h: winH, lit: rng() });
              if (rng() < 0.32) det.acs.push({ ...rec, lx: lx + (face ? -1 : 1) * (winW / 2 + 0.6), ly: ly - winH * 0.35 });
            }
          }
        }
      }
    }
    // the parapet round this setback's roof, with the roof deck inside it
    const par = shadowed(new THREE.Mesh(new THREE.BoxGeometry(ww + 0.34, 0.8, dd + 0.34), mats.trim));
    par.position.set(0, yBase + seg + 0.25, 0);
    grp.add(par);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.3, 0.75, dd - 0.3), mats.roof);
    inner.position.set(0, yBase + seg + 0.33, 0);
    grp.add(inner);
    const rTop = yBase + seg + 0.62;
    for (let k = 0; k < 1 + ((rng() * 3) | 0); k++) det.tanks.push({ x, z, ry, lx: (rng() - 0.5) * (ww - 3), lz: (rng() - 0.5) * (dd - 3), y: rTop, s: 0.75 + rng() * 0.6 });
    if (rng() < 0.8) {
      const st = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.4), mats.trim));
      st.position.set((rng() - 0.5) * Math.max(0.5, ww - 5), rTop + 1.3, (rng() - 0.5) * Math.max(0.5, dd - 5));
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 2.7), mats.roof);
      cap.position.set(st.position.x, rTop + 2.7, st.position.z);
      grp.add(st, cap);
    }
    if (rng() < 0.55) {
      const L = 4 + rng() * 5;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, L, 6), mats.steel);
      mast.position.set((rng() - 0.5) * (ww - 2), rTop + L / 2, (rng() - 0.5) * (dd - 2));
      grp.add(mast);
    }
    floorsUsed = (floorsUsed + nf) % 8;
    yBase += seg;
    ww = Math.max(6, ww * (0.74 + rng() * 0.14));
    dd = Math.max(6, dd * (0.76 + rng() * 0.14));
  }
  for (const [fr, off] of [[Math.PI, -d / 2]]) {
    // a sign board over each shop, standing out from the wall above the awning
    const nb = bays(w);
    for (let c = 0; c < nb; c++) {
      if (rng() < 0.25) continue;
      const lxl = -w / 2 + (c + 0.5) * (w / nb);
      det.signs.push({ x, z, ry, lx: fr ? -lxl : lxl, lz: off, ly: floorH * 1.18, face: fr, w: (w / nb) * (0.7 + rng() * 0.25), col: (rng() * 6) | 0 });
    }
    // the awning over the shopfronts
    const aw = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, 0.14, 1.6), mats.trim));
    aw.position.set(0, floorH * 0.96, off + Math.sign(off) * 0.75);
    grp.add(aw);
  }
  g.add(grp);
}

export function cityBackdrop({ n = 26, radius = 160, seed = 3, floorH = 3.1, near = 0, ground = null } = {}) {
  const rng = seeded(seed);
  const g = new THREE.Group();
  // a street of blocks is not one colour: painted render, white tile, brick, green tile,
  // sand-coloured render, grey panel
  const bases = ['#c9c1b2', '#8e9698', '#d2c4a6', '#8e5c46', '#7c8e84', '#e0dacc', '#a88468', '#8a96a6', '#c0a880', '#6e7276'];
  const kinds = ['flats', 'office', 'flats', 'flats', 'flats', 'office', 'flats', 'office', 'flats', 'office'];
  // trim, roof and steel are shared by every block, so the merge leaves one draw each
  const trim = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x55534e, roughness: 0.95 });
  const steel = metal(0x8a8e90, 0.6);
  const shopMat = (() => { const sm = shopMaps(seed * 5 + 1); return new THREE.MeshStandardMaterial({ map: sm.day, emissiveMap: sm.night, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.75 }); })();
  const palette = bases.map((b, i) => {
    const k = kinds[i % kinds.length];
    const f = facadeMaps(b, k, seed * 7 + i);
    return { kind: k, wall: new THREE.MeshStandardMaterial({ map: f.day, roughness: 0.9 }), shop: shopMat, trim, roof, steel };
  });
  const det = { tanks: [], acs: [], balconies: [], windows: [], signs: [] };
  // two rows of blocks along an arc across the canal, the back row taller
  for (let i = 0; i < n + near; i++) {
    // `near` extra blocks stand closer than the rest, where the storeys can be read
    const front = i >= n;
    const row = i % 2;
    const a = -Math.PI * 0.98 + ((i % n) / n) * Math.PI * 0.96 + (rng() - 0.5) * 0.05;
    const r = front ? radius * (0.5 + rng() * 0.12) : radius * (row ? 1.35 + rng() * 0.5 : 0.78 + rng() * 0.22);
    const p = palette[(rng() * palette.length) | 0];
    const w = 16 + rng() * 20, d = 13 + rng() * 10;
    const tall = rng() < 0.12 ? 1.8 : 1;
    const hgt = Math.round(((front ? 12 : row ? 22 : 14) + rng() * (front ? 20 : row ? 46 : 32)) * tall / floorH) * floorH;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    // stand on the lowest ground under the footprint, so the shop storey is never buried
    let y0 = 0;
    if (ground) { y0 = 1e9; for (const [ox, oz] of [[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]) y0 = Math.min(y0, ground(bx + ox, bz + oz)); y0 -= 0.15; }
    const n0 = { t: det.tanks.length, a: det.acs.length, b: det.balconies.length, w: det.windows.length, s: det.signs.length };
    buildingMesh(g, det, { w, d, hgt, floorH, kind: p.kind, mats: p, rng, x: bx, z: bz, ry: -a + Math.PI / 2 + (rng() - 0.5) * 0.12, y0 });
    for (const [k, from] of [['tanks', n0.t], ['acs', n0.a], ['balconies', n0.b], ['windows', n0.w], ['signs', n0.s]]) {
      for (let j = from; j < det[k].length; j++) { const q = det[k][j]; if (q.y != null) q.y += y0; if (q.ly != null) q.ly += y0; }
    }
  }
  bakeStatic(g);
  g.traverse((o) => { if (o.isMesh) o.userData.windows = true; });
  // instanced roof tanks: a drum on four legs, as on every roof in the city
  const tankMat = metal(0x9a9e9c, 0.65);
  const tankParts = [];
  { const drum = new THREE.CylinderGeometry(1.0, 1.0, 1.5, 14); drum.translate(0, 1.5, 0); tankParts.push(drum);
    for (const [lx, lz] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const leg = new THREE.BoxGeometry(0.12, 0.8, 0.12); leg.translate(lx, 0.4, lz); tankParts.push(leg); }
    const lid = new THREE.CylinderGeometry(1.02, 1.02, 0.1, 14); lid.translate(0, 2.3, 0); tankParts.push(lid); }
  const tankGeo = mergeGeometries(tankParts);
  const place = (pts, geo, mat, lift = 0) => {
    if (!pts.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, pts.length);
    const o = new THREE.Object3D();
    pts.forEach((q, i) => {
      const c = Math.cos(q.ry), s2 = Math.sin(q.ry);
      o.position.set(q.x + (q.lx ?? 0) * c + (q.lz ?? 0) * s2, (q.y ?? q.ly ?? 0) + lift, q.z - (q.lx ?? 0) * s2 + (q.lz ?? 0) * c);
      o.rotation.set(0, q.ry + (q.face || 0), 0);
      o.scale.setScalar(q.s || 1);
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = false; im.receiveShadow = true;
    im.computeBoundingSphere();
    return im;
  };
  const t = place(det.tanks, tankGeo, tankMat); if (t) g.add(t);
  // air conditioners: a box with a grille and a bracket
  const acParts = [];
  { const body = new THREE.BoxGeometry(0.9, 0.62, 0.34); body.translate(0, 0, 0.2); acParts.push(body);
    const fan = new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12); fan.rotateX(Math.PI / 2); fan.translate(0, 0, 0.38); acParts.push(fan);
    const br = new THREE.BoxGeometry(1.0, 0.06, 0.1); br.translate(0, -0.34, 0.06); acParts.push(br); }
  const acMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.6, metalness: 0.15 });
  const ac = place(det.acs, mergeGeometries(acParts), acMat); if (ac) g.add(ac);
  // balconies: a slab, a solid parapet panel, a rail on top and, on some, a line of washing
  const balParts = [];
  { const slab = new THREE.BoxGeometry(1, 0.16, 1.2); slab.translate(0, 0, 0.6); balParts.push(slab);
    const panel = new THREE.BoxGeometry(1, 0.85, 0.07); panel.translate(0, 0.5, 1.17); balParts.push(panel);
    for (const sx of [-0.5, 0.5]) { const sp = new THREE.BoxGeometry(0.06, 0.85, 1.2); sp.translate(sx, 0.5, 0.6); balParts.push(sp); }
    const rail = new THREE.BoxGeometry(1.02, 0.05, 0.08); rail.translate(0, 1.0, 1.17); balParts.push(rail); }
  const balMat = new THREE.MeshStandardMaterial({ color: 0xcbc6ba, roughness: 0.85 });
  const placeScaled = (pts, geo, mat, sx = (q) => q.w || 1) => {
    if (!pts.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, pts.length);
    const o = new THREE.Object3D();
    pts.forEach((q, i) => {
      const c = Math.cos(q.ry), s2 = Math.sin(q.ry);
      o.position.set(q.x + q.lx * c + q.lz * s2, q.ly, q.z - q.lx * s2 + q.lz * c);
      o.rotation.set(0, q.ry + (q.face || 0), 0);
      o.scale.set(sx(q), q.h || 1, 1);
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    });
    im.castShadow = false; im.receiveShadow = true;
    im.computeBoundingSphere();
    return im;
  };
  { const b = placeScaled(det.balconies, mergeGeometries(balParts), balMat, (q) => q.w); if (b) g.add(b); }
  // washing: a few cloths of every colour hanging on a line across the balcony
  {
    const parts = [];
    const crng = seeded(seed * 11 + 5);
    for (let k = 0; k < 5; k++) {
      const w = 0.12 + crng() * 0.12, h = 0.35 + crng() * 0.35;
      const cl = new THREE.PlaneGeometry(w, h); cl.translate(-0.4 + k * 0.2, 1.85 - h / 2, 0.9);
      const col = new THREE.Color().setHSL(crng(), 0.35 + crng() * 0.3, 0.45 + crng() * 0.35);
      const cc = new Float32Array(cl.attributes.position.count * 3);
      for (let i = 0; i < cl.attributes.position.count; i++) { cc[i * 3] = col.r; cc[i * 3 + 1] = col.g; cc[i * 3 + 2] = col.b; }
      cl.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      parts.push(cl);
    }
    const line = new THREE.BoxGeometry(1.0, 0.015, 0.015); line.translate(0, 1.86, 0.9);
    const lc = new Float32Array(line.attributes.position.count * 3).fill(0.25); line.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    parts.push(line);
    const geo = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
    const m = placeScaled(det.balconies.filter((q) => q.laundry), geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), (q) => q.w);
    if (m) g.add(m);
  }
  /* Windows: a unit-sized surround (head, jambs, a projecting sill) and a mullion, scaled per
     opening; the glass sits back in the reveal. The glass is one instanced mesh with a dark,
     smooth, reflective material — it shows the sky — and a per-window night light: about
     four in ten are lit after dark, warm or cool, set by an instance attribute. */
  const winParts = [];
  { const t = 0.08, dpt = 0.22;
    for (const [px, py, sw, shh] of [[0, 0.5 + t / 2, 1 + t * 2, t], [-0.5 - t / 2, 0, t, 1], [0.5 + t / 2, 0, t, 1]]) {
      const b = new THREE.BoxGeometry(sw, shh, dpt); b.translate(px, py, dpt / 2); winParts.push(b);
    }
    const sill = new THREE.BoxGeometry(1 + t * 3, t * 0.9, dpt + 0.1); sill.translate(0, -0.5 - t * 0.45, (dpt + 0.1) / 2); winParts.push(sill);
    const mull = new THREE.BoxGeometry(0.035, 1, 0.05); mull.translate(0, 0, 0.06); winParts.push(mull); }
  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.7 });
  { const m = placeScaled(det.windows, mergeGeometries(winParts), winFrameMat, (q) => q.w); if (m) { m.castShadow = true; g.add(m); } }
  {
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0, 0.03);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x1a232a, roughness: 0.06, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2, emissive: 0xffffff, emissiveIntensity: 0 });
    const im = placeScaled(det.windows, geo, glass, (q) => q.w);
    if (im) {
      // per window: some panes have a pale curtain or blind behind them; some are lit at night
      const lit = new Float32Array(det.windows.length * 3), tint = new THREE.Color();
      const crng = seeded(seed * 3 + 1);
      det.windows.forEach((q, i) => {
        const curtain = crng() < 0.3;
        tint.setRGB(1, 1, 1);
        if (curtain) tint.setRGB(2.4 + crng(), 2.2 + crng(), 1.9 + crng() * 0.6);
        im.setColorAt(i, tint);
        if (q.lit < 0.42) {
          const warm = crng() < 0.72;
          lit[i * 3] = warm ? 1.0 : 0.62; lit[i * 3 + 1] = warm ? 0.78 + crng() * 0.15 : 0.8; lit[i * 3 + 2] = warm ? 0.48 + crng() * 0.2 : 1.0;
        }
      });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 3));
      glass.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLit; varying vec3 vLit;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLit * 1.6;');
      };
      glass.customProgramCacheKey = () => 'cityglass';
      im.userData.windows = true;
      g.add(im);
    }
  }
  // grime streaks run down the wall from the ends of every sill
  {
    const tx = canvasTex(32, 128, (x, W, H) => {
      x.clearRect(0, 0, W, H);
      for (const cx of [4, 27]) {
        const gr = x.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, 'rgba(48,44,36,0.55)'); gr.addColorStop(1, 'rgba(48,44,36,0)');
        x.fillStyle = gr; x.fillRect(cx - 3, 0, 6, H);
      }
      const g2 = x.createLinearGradient(0, 0, 0, H * 0.5);
      g2.addColorStop(0, 'rgba(48,44,36,0.25)'); g2.addColorStop(1, 'rgba(48,44,36,0)');
      x.fillStyle = g2; x.fillRect(0, 0, W, H * 0.5);
    });
    tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
    const geo = new THREE.PlaneGeometry(1.15, 1.4); geo.translate(0, -0.7 - 0.58, 0.012);
    const mat = new THREE.MeshStandardMaterial({ map: tx, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = placeScaled(det.windows.filter((q, i) => (i * 7919) % 10 < 6), geo, mat, (q) => q.w);
    if (m) { m.renderOrder = 1; m.scale.y = 1; g.add(m); }
  }
  // projecting shop signs: a lit box over each shop, in the strip's colours
  {
    const geo = new THREE.BoxGeometry(1, 0.85, 0.22); geo.translate(0, 0, 0.11);
    const mat = new THREE.MeshStandardMaterial({ map: (shopMaps(seed * 5 + 1).signs), roughness: 0.6, emissive: 0xffffff, emissiveMap: shopMaps(seed * 5 + 1).signs, emissiveIntensity: 0 });
    const m = placeScaled(det.signs, geo, mat, (q) => q.w);
    if (m) {
      const cols = [0xb8432f, 0x2f63a8, 0xc8912a, 0x2f7a52, 0x8a3a6a, 0xd8d2c4].map((c) => new THREE.Color(c).multiplyScalar(1.6));
      det.signs.forEach((q, i) => m.setColorAt(i, cols[q.col % cols.length]));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      // each sign shows its own word from the atlas (front face only; the edges take a sliver)
      const NW = shopMaps(seed * 5 + 1).signs.userData.words;
      const idx = new Float32Array(det.signs.length);
      const wr = seeded(seed * 13 + 2);
      for (let i = 0; i < idx.length; i++) idx[i] = (wr() * NW) | 0;
      m.geometry.setAttribute('aWord', new THREE.InstancedBufferAttribute(idx, 1));
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWord;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>
            vMapUv = vec2((vMapUv.x + aWord) / ${NW.toFixed(1)}, vMapUv.y);
            vEmissiveMapUv = vMapUv;`);
      };
      mat.customProgramCacheKey = () => 'citysign';
      m.userData.windows = true;
      g.add(m);
    }
  }
  return g;
}

/* A concrete utility pole with a transformer, cross-arms and insulators. The wires between
   poles are drawn by `wires()` so they can sag across the whole run. */
// one set of materials for every pole, so a whole line of them merges into a few draws
let POLE_M = null;
const poleMats = () => (POLE_M = POLE_M || {
  conc: new THREE.MeshStandardMaterial({ map: tex('concrete_albedo_slimshi.jpg', { repeat: 1 }), color: 0xa8a49a, roughness: 0.95 }),
  arm: metal(0x6a6e70, 0.7),
  ins: new THREE.MeshStandardMaterial({ color: 0x6a7a5a, roughness: 0.4 }),
  tr: metal(0x8a8276, 0.5),
  coil: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.8 })
});
export function utilityPole({ height = 9, arms = 2 } = {}) {
  const g = new THREE.Group();
  const PM = poleMats();
  const conc = PM.conc;
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, height, 10), conc));
  pole.position.y = height / 2;
  g.add(pole);
  const armM = PM.arm;
  for (let i = 0; i < arms; i++) {
    const y = height - 0.5 - i * 1.1;
    const arm = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.09), armM));
    arm.position.set(0, y, 0);
    g.add(arm);
    for (const x of [-0.75, 0, 0.75]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.16, 8), PM.ins);
      ins.position.set(x, y + 0.13, 0);
      g.add(ins);
    }
  }
  // a transformer drum and a bundle of slack cable, the way they actually hang
  const tr = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.8, 12), PM.tr));
  tr.position.set(0.3, height - 2.6, 0);
  g.add(tr);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 14), PM.coil);
  coil.position.set(-0.25, height - 3.4, 0.05); coil.rotation.y = 0.4;
  g.add(coil);
  bakeStatic(g);
  g.userData.tops = [];
  for (let i = 0; i < arms; i++) for (const x of [-0.75, 0, 0.75]) g.userData.tops.push(new THREE.Vector3(x, height - 0.37 - i * 1.1, 0));
  return g;
}

/* Sagging wires between a list of points, as one line mesh per strand. */
export function wires(runs, { sag = 0.9, color = 0x121212, radius = 0.018 } = {}) {
  const geos = [];
  for (const [a, b] of runs) {
    const n = 10, mid = a.clone().add(b).multiplyScalar(0.5);
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, radius, 4, false));
  }
  if (!geos.length) return new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  m.castShadow = false;
  return m;
}

export function guardrail(length = 30) {
  const g = new THREE.Group();
  const m = metal(0xb8bcbe, 0.4);
  const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(length, 0.3, 0.05), m));
  rail.position.y = 0.7;
  g.add(rail);
  for (let x = -length / 2; x <= length / 2; x += 2) {
    const p = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), m));
    p.position.set(x, 0.4, -0.05);
    g.add(p);
  }
  return bakeStatic(g);
}

export function chainFence(length = 30, height = 2.2) {
  const g = new THREE.Group();
  // the wire: a galvanised grey, darker at the top of each strand so the diamond has depth
  const meshTex = canvasTex(128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let i = -w; i < w * 2; i += 16) {
      x.strokeStyle = 'rgba(150,155,152,1)'; x.lineWidth = 3.2;
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke();
      x.strokeStyle = 'rgba(108,112,110,1)'; x.lineWidth = 1.4;
      x.beginPath(); x.moveTo(i + 1.4, 0); x.lineTo(i + h + 1.4, h); x.stroke();
      x.strokeStyle = 'rgba(156,161,158,1)'; x.lineWidth = 3.2;
      x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke();
      x.strokeStyle = 'rgba(112,116,114,1)'; x.lineWidth = 1.4;
      x.beginPath(); x.moveTo(i + 1.4, h); x.lineTo(i + h + 1.4, 0); x.stroke();
    }
  }, [length / 0.75, height / 0.75]);
  // the net sags a little between posts, so it is a sheet with give, not a decal
  const segX = Math.max(2, Math.round(length / 0.4)), segY = 6;
  const netGeo = new THREE.PlaneGeometry(length, height, segX, segY);
  const np = netGeo.attributes.position;
  for (let k = 0; k < np.count; k++) {
    const t = (np.getX(k) + length / 2) / length;
    const sag = Math.sin((t * (length / 3)) % 1 * Math.PI) * 0.035 + 0.02;
    const v = (np.getY(k) + height / 2) / height;
    np.setY(k, np.getY(k) - sag * (1 - v * v * 0.4));
  }
  netGeo.computeVertexNormals();
  const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ map: meshTex, alphaTest: 0.42, side: THREE.DoubleSide, metalness: 0.55, roughness: 0.55, color: 0xcfd2ce }));
  net.position.y = height / 2;
  net.castShadow = true;
  g.add(net);
  const m = metal(0x7d8284, 0.55);
  const foot = new THREE.MeshStandardMaterial({ color: 0x8e8a80, roughness: 0.98 });
  for (let x = -length / 2; x <= length / 2; x += 3) {
    const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, height + 0.2, 10), m));
    p.position.set(x, (height + 0.2) / 2, 0);
    g.add(p);
    // a concrete collar at the base and a cap on top
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.20, 10), foot);
    base.position.set(x, 0.05, 0); g.add(base);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), m);
    cap.position.set(x, height + 0.2, 0); g.add(cap);
    if (Math.abs(x - length / 2) < 0.1 || Math.abs(x + length / 2) < 0.1) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 6), m);
      br.position.set(x, height * 0.45, -0.55); br.rotation.x = 0.95; g.add(br);
    }
  }
  // a top rail and a bottom tension wire
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, length, 8), m);
  rail.rotation.z = Math.PI / 2; rail.position.y = height + 0.16; rail.castShadow = true; g.add(rail);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, length, 6), m);
  wire.rotation.z = Math.PI / 2; wire.position.y = 0.06; g.add(wire);
  return g;
}

export function deadTree(seed = 1) {
  const rng = seeded(seed);
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ map: tex('bark_albedo_slimshi.jpg'), color: 0x9a9184, roughness: 1 });
  const barkDark = new THREE.MeshStandardMaterial({ map: tex('bark_albedo_slimshi.jpg'), color: 0x6e675c, roughness: 1 });
  // a flare of roots at the foot: it grew here, it was not pushed in
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rng();
    const r = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 6), barkDark));
    r.position.set(Math.cos(a) * 0.22, 0.16, Math.sin(a) * 0.22);
    r.rotation.set(Math.cos(a) * Math.PI * 0.42, 0, -Math.sin(a) * Math.PI * 0.42);
    g.add(r);
  }
  // a tapered limb; children leave from its far end and from a knuckle part way along,
  // which is what a bare tree actually does
  const grow = (from, dir, len, r0, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    const geo = new THREE.CylinderGeometry(r0 * 0.5, r0, len, 7);
    geo.translate(0, len / 2, 0);
    // the bark runs along the limb, not around it, so a bare trunk is not a smooth pole
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.9, uv.getY(k) * len * 0.5);
    const m = shadowed(new THREE.Mesh(geo, depth > 1 ? bark : barkDark));
    m.position.copy(from);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(m);
    if (depth > 0) {
      const n = 2 + (rng() > 0.55 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const side = rng() < 0.35 ? 0.45 + rng() * 0.25 : 1;
        const origin = from.clone().addScaledVector(dir, len * side);
        const nd = dir.clone().add(new THREE.Vector3((rng() - 0.5) * 1.9, rng() * 0.5 - 0.15, (rng() - 0.5) * 1.9)).normalize();
        grow(origin, nd, len * (0.42 + rng() * 0.22) * (side < 1 ? 0.75 : 1), r0 * 0.58, depth - 1);
      }
    }
  };
  grow(new THREE.Vector3(), new THREE.Vector3((rng() - 0.5) * 0.10, 1, (rng() - 0.5) * 0.10).normalize(), 3.0, 0.20, 4);
  // the broken crown: a splintered stub, not a clean cut
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const sp = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 5), barkDark));
    sp.position.set(Math.cos(a) * 0.05, 3.02 + rng() * 0.1, Math.sin(a) * 0.05);
    sp.rotation.set((rng() - 0.5) * 0.5, 0, (rng() - 0.5) * 0.5);
    g.add(sp);
  }
  return bakeStatic(g);
}

/* ---------- the boat ---------- */

export function boat() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f2ee, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const stripe = new THREE.MeshStandardMaterial({ color: 0x1e4a7a, roughness: 0.5 });
  // hull: a lathe-like shape lofted along the length
  const L = 9, B = 3.0;
  const shape = new THREE.Shape();
  shape.moveTo(-B / 2, 0.5); shape.quadraticCurveTo(-B / 2, -0.7, 0, -0.9); shape.quadraticCurveTo(B / 2, -0.7, B / 2, 0.5); shape.lineTo(-B / 2, 0.5);
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, steps: 24 });
  const p = hullGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i) / L;                       // 0 stern .. 1 bow
    const taper = z > 0.6 ? 1 - Math.pow((z - 0.6) / 0.4, 1.6) * 0.95 : 1;
    p.setX(i, p.getX(i) * taper);
    p.setY(i, p.getY(i) + (z > 0.7 ? Math.pow((z - 0.7) / 0.3, 2) * 0.5 : 0));
  }
  hullGeo.computeVertexNormals();
  hullGeo.translate(0, 0, -L * 0.62);
  const hull = shadowed(new THREE.Mesh(hullGeo, hullMat));
  g.add(hull);
  const band = shadowed(new THREE.Mesh(new THREE.BoxGeometry(B + 0.04, 0.12, L * 0.62), stripe));
  band.position.set(0, 0.3, -L * 0.62 + L * 0.31);
  g.add(band);
  // deck (teak planks mounted with weathered_dock_wood_slimshi.jpg)
  const boatDeckMat = woodMat(0.7, 0xd8c8a8).clone();
  applyCustomMap(boatDeckMat, 'map', 'weathered_dock_wood_slimshi.jpg', { repeat: [2, 4] });
  const deck = shadowed(new THREE.Mesh(new THREE.BoxGeometry(B - 0.2, 0.06, L * 0.7), boatDeckMat));
  deck.position.set(0, 0.42, -L * 0.62 + L * 0.36);
  g.add(deck);
  // gunwale rail
  const railM = metal(0xd8dde0, 0.2);
  const railPts = [];
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    const z = -L * 0.62 + t * L * 0.95;
    const zz = (z + L * 0.62) / L;
    const taper = zz > 0.6 ? 1 - Math.pow((zz - 0.6) / 0.4, 1.6) * 0.95 : 1;
    railPts.push(new THREE.Vector3(B / 2 * taper - 0.08, 1.15 + (zz > 0.7 ? Math.pow((zz - 0.7) / 0.3, 2) * 0.5 : 0), z));
  }
  for (const s of [-1, 1]) {
    const pts = railPts.map((v) => new THREE.Vector3(v.x * s, v.y, v.z));
    g.add(shadowed(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.025, 6), railM)));
    for (let k = 0; k < pts.length; k += 4) {
      const post = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.7, 6), railM));
      post.position.set(pts[k].x, pts[k].y - 0.35, pts[k].z);
      g.add(post);
    }
  }
  // cabin behind the angler
  const cabin = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.9, 2.6, 3, 0.15), hullMat));
  cabin.position.set(0, 1.4, 1.8);
  g.add(cabin);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.05), new THREE.MeshPhysicalMaterial({ color: 0x1a2a34, roughness: 0.05, metalness: 0.2, clearcoat: 1 }));
  glass.position.set(0, 1.85, 0.48);
  g.add(glass);
  // rod holders
  for (const x of [-1.2, 1.2]) {
    const h = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.25, 10, 1, true), railM));
    h.position.set(x, 1.1, -2.5); h.rotation.x = -0.5;
    g.add(h);
  }
  // a cool box on deck
  const box = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.45, 0.45, 3, 0.05), plastic(0x2a6aa8, 0.45)));
  box.position.set(-0.9, 0.68, -0.4);
  g.add(box);
  return bakeStatic(g);
}

export function lighthouse() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb03028, roughness: 0.6 });
  const tower = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 16, 20), white));
  tower.position.y = 8;
  g.add(tower);
  for (let k = 0; k < 3; k++) {
    const band = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.6 - k * 0.22 + 0.02, 1.72 - k * 0.22 + 0.02, 1.6, 20), red));
    band.position.y = 3 + k * 4.6;
    g.add(band);
  }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.4, 16), new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe0a0, emissiveIntensity: 2.5 }));
  lamp.position.y = 16.8;
  const cap = shadowed(new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.4, 16), red));
  cap.position.y = 18.2;
  g.add(lamp, cap);
  g.userData.lamp = lamp;
  return g;
}

export function island(seed = 1, r = 60, h = 30) {
  const rng = seeded(seed);
  const geo = new THREE.ConeGeometry(r, h, 48, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const n = Math.sin(a * 3 + seed) * 0.15 + Math.sin(a * 7 + seed * 2) * 0.08 + (rng() - 0.5) * 0.05;
    const k = 1 + n;
    p.setXYZ(i, x * k, y * (1 + n * 0.6), z * k);
  }
  geo.computeVertexNormals();
  const cols = new Float32Array(p.count * 3);
  const rock = new THREE.Color(0x6a6458), green = new THREE.Color(0x3f5a32);
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) + h / 2) / h;
    const c = rock.clone().lerp(green, clamp((y - 0.15) * 3, 0, 1));
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.position.y = h / 2 - 4;
  m.receiveShadow = true;
  return m;
}

export { canvasTex };


/* ---------- lived-in details ---------- */

/* A big fishing umbrella (钓伞), canvas with ribs. */
export function umbrella({ color = 0x2f6a4e, radius = 1.25 } = {}) {
  const g = new THREE.Group();
  const shaft = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 2.2, 8), metal(0x5a5e60, 0.4)));
  shaft.position.y = 1.1;
  g.add(shaft);
  const canopyGeo = new THREE.ConeGeometry(radius, 0.45, 16, 3, true);
  const p = canopyGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const sag = (Math.cos(a * 16) * 0.5 + 0.5) * 0.04 * (Math.hypot(x, z) / radius);
    p.setY(i, p.getY(i) - sag);
  }
  canopyGeo.computeVertexNormals();
  const canopyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  applyCustomMap(canopyMat, 'map', 'prop_fishing_umbrella_uv_fabric', {
    repeat: [1.55, 1.55], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xe2e8e4); }
  });
  applyCustomMap(canopyMat, 'bumpMap', 'prop_fishing_umbrella_uv_fabric', {
    repeat: [1.55, 1.55], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.010; }
  });
  const canopy = shadowed(new THREE.Mesh(canopyGeo, canopyMat));
  canopy.position.y = 2.25;
  g.add(canopy);
  const ribM = metal(0x3a3e40, 0.4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, radius * 1.05, 4), ribM);
    rib.position.set(Math.cos(a) * radius * 0.5, 2.12, Math.sin(a) * radius * 0.5);
    rib.rotation.set(0, -a, Math.PI / 2 - 0.36);
    g.add(rib);
  }
  return bakeStatic(g);
}

export function baitBoxes() {
  const g = new THREE.Group();
  const cols = [0xd8643a, 0x3a7ad8, 0xe8c040];
  cols.forEach((c, i) => {
    const b = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.06, 0.11, 2, 0.012), plastic(c, 0.5)));
    b.position.set(i * 0.18, 0.03, (i % 2) * 0.03);
    g.add(b);
    const lid = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.165, 0.012, 0.115, 2, 0.005), new THREE.MeshPhysicalMaterial({ color: 0xf0f0e8, transparent: true, opacity: 0.6, roughness: 0.2 })));
    lid.position.set(i * 0.18, 0.066, (i % 2) * 0.03);
    g.add(lid);
  });
  const thermosMat = new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 0.95, roughness: 0.24, clearcoat: 0.62, clearcoatRoughness: 0.12 });
  applyCustomMap(thermosMat, 'map', 'prop_thermos_brushed_steel_condensation_slimshi.jpg', {
    repeat: [1, 1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xe4edf0); }
  });
  applyCustomMap(thermosMat, 'bumpMap', 'prop_thermos_brushed_steel_condensation_slimshi.jpg', {
    repeat: [1, 1], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.0021; }
  });
  const thermos = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.26, 16), thermosMat));
  thermos.position.set(0.62, 0.13, 0.02);
  const cap = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 16), plastic(0x2a2e30, 0.5)));
  cap.position.set(0.62, 0.29, 0.02);
  g.add(thermos, cap);
  g.userData.steamLocal = new THREE.Vector3(0.62, 0.35, 0.02);
  return bakeStatic(g);
}

/* A far-off angler under an umbrella: a dark shape with a pole, enough at 80 m. */
export function distantAngler(color = 0x3a5a7a) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  body.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), m); head.position.y = 1.32;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xd8c890, roughness: 0.9 })); hat.position.y = 1.44;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 5.4, 5), m);
  pole.position.set(0, 1.4, -2.4); pole.rotation.x = -1.35;
  // the pole pivots at the hands so it can be lifted now and then
  const pivot = new THREE.Group(); pivot.position.set(0, 1.0, -0.2); pivot.userData.keep = true; pivot.userData.anglerPole = { base: 0, kind: 'pole' };
  pole.position.sub(pivot.position);
  pivot.add(pole);
  g.add(body, head, hat, pivot);
  const u = umbrella({ color: [0x2f6a4e, 0x2a4a7a, 0x8a3a2a][(Math.random() * 3) | 0], radius: 1.1 });
  u.position.set(0.4, 0, 0.3);
  g.add(u);
  return bakeStatic(g);
}

export function drainPipe() {
  const g = new THREE.Group();
  const pipe = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a5e58, roughness: 0.8, side: THREE.DoubleSide })));
  pipe.rotation.x = Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x0a0c0a }));
  inner.position.z = -0.12;
  const rust = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.0), new THREE.MeshStandardMaterial({ color: 0x5a3a22, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false }));
  rust.position.set(0, -0.6, 0.31);
  g.add(pipe, inner, rust);
  return g;
}

export function shoppingCart() {
  const g = new THREE.Group();
  const m = metal(0xa8acae, 0.45);
  const rail = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = shadowed(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.45), m));
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  const basketY = 0.55, basketW = 0.55, basketH = 0.45, basketD = 0.85;
  const rimT = 0.018, wireT = 0.012, postT = 0.016;
  const topY = basketY + basketH / 2, botY = basketY - basketH / 2;
  const halfW = basketW / 2, halfD = basketD / 2;
  const insetW = basketW * 0.82 * 0.5, insetD = basketD * 0.82 * 0.5;

  // top rim
  rail(basketW, rimT, rimT, 0, topY, -halfD);
  rail(basketW, rimT, rimT, 0, topY, halfD);
  rail(rimT, rimT, basketD, -halfW, topY, 0);
  rail(rimT, rimT, basketD, halfW, topY, 0);
  // base frame
  rail(basketW * 0.82, wireT, wireT, 0, botY, -insetD);
  rail(basketW * 0.82, wireT, wireT, 0, botY, insetD);
  rail(wireT, wireT, basketD * 0.82, -insetW, botY, 0);
  rail(wireT, wireT, basketD * 0.82, insetW, botY, 0);
  // posts
  for (const x of [-halfW, halfW]) for (const z of [-halfD, halfD]) rail(postT, basketH, postT, x, basketY, z);
  // side lattice
  for (const y of [basketY - 0.08, basketY + 0.04]) {
    rail(basketW * 0.86, wireT, wireT, 0, y, -halfD + 0.02);
    rail(basketW * 0.86, wireT, wireT, 0, y, halfD - 0.02);
  }
  for (const z of [-0.26, 0, 0.26]) {
    rail(wireT, basketH * 0.62, wireT, -halfW + 0.02, basketY - 0.01, z);
    rail(wireT, basketH * 0.62, wireT, halfW - 0.02, basketY - 0.01, z);
  }
  for (const x of [-0.16, 0, 0.16]) {
    rail(wireT, basketH * 0.72, wireT, x, basketY - 0.02, -halfD + 0.02);
    rail(wireT, basketH * 0.72, wireT, x, basketY - 0.02, halfD - 0.02);
  }
  for (const z of [-0.24, 0, 0.24]) rail(basketW * 0.74, wireT, wireT, 0, botY + 0.05, z);
  const handle = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 10), m));
  handle.rotation.z = Math.PI / 2; handle.position.set(0, topY + 0.12, -0.45);
  g.add(handle);
  for (const sx of [-1, 1]) rail(0.018, 0.17, 0.018, sx * 0.17, topY + 0.04, -0.42, 0.25, 0, 0);
  for (const x of [-0.20, 0.20]) rail(0.02, 0.48, 0.02, x, 0.29, -0.20);
  for (const x of [-0.24, 0.24]) for (const z of [-0.35, 0.35]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    w.position.set(x, 0.06, z); w.rotation.y = Math.PI / 2; g.add(w);
  }
  g.rotation.set(0.5, 0.6, 0.35);
  return g;
}

export function stoneLantern() {
  const g = new THREE.Group();
  const st = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.95, map: tex('rock_albedo_slimshi.jpg', { repeat: 0.5 }) });
  applyCustomMap(st, 'map', 'arch_stone_lantern_carved_granite_slimshi.jpg', {
    repeat: [0.65, 0.65], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd6d2ca); }
  });
  applyCustomMap(st, 'bumpMap', 'arch_stone_lantern_carved_granite_slimshi.jpg', {
    repeat: [0.65, 0.65], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.010; }
  });
  const parts = [
    [new THREE.CylinderGeometry(0.28, 0.32, 0.12, 6), 0.06], [new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), 0.47],
    [new THREE.CylinderGeometry(0.24, 0.2, 0.08, 6), 0.86], [new THREE.BoxGeometry(0.3, 0.26, 0.3), 1.03],
    [new THREE.ConeGeometry(0.38, 0.28, 6), 1.3], [new THREE.SphereGeometry(0.06, 8, 6), 1.48]
  ];
  for (const [geo, y] of parts) { const m = shadowed(new THREE.Mesh(geo, st)); m.position.y = y; g.add(m); }
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.31), new THREE.MeshStandardMaterial({ color: 0xffd090, emissive: 0xffa040, emissiveIntensity: 0.8 }));
  glow.position.y = 1.03; glow.userData.keep = true;
  g.add(glow);
  return g;
}

export function buoy(color = 0xe05a2a) {
  const g = new THREE.Group();
  const b = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), plastic(color, 0.5)));
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), metal(0x6a6e70)));
  pole.position.y = 0.7;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), new THREE.MeshStandardMaterial({ color: 0xf0d040, side: THREE.DoubleSide }));
  flag.position.set(0.18, 1.15, 0);
  g.add(b, pole, flag);
  return g;
}

export function mooringBollard() {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x8a7d6e, metalness: 0.82, roughness: 0.58 });
  applyCustomMap(iron, 'map', 'harbor_rusted_mooring_bollard_iron', {
    repeat: [1.1, 1.1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd0c0ac); }
  });
  applyCustomMap(iron, 'bumpMap', 'harbor_rusted_mooring_bollard_iron', {
    repeat: [1.1, 1.1], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.016; }
  });
  const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.42, 20), iron));
  base.position.y = 0.21;
  const head = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 16), iron));
  head.position.y = 0.47;
  const hornGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.38, 14);
  hornGeo.rotateZ(Math.PI / 2);
  const horn = shadowed(new THREE.Mesh(hornGeo, iron));
  horn.position.y = 0.49;
  const rim = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 20), iron));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.36;
  g.add(base, head, horn, rim);
  return bakeStatic(g);
}

/* ---------- the angler's dock, rebuilt ----------
   Drop-in for the props module's fishingPlatform (same arguments, same returned shape). Boards
   are boards here: nine lengths of timber each with its own uv window and tint, bevelled
   edges, a dark sheet under the gaps so every joint reads as a joint, stringers and diagonal
   braces, square piles that run down past the bed, an algae and wet band at the waterline,
   and a wet, darker front edge. Callers that want it import it as PL.fishingPlatform. */
const dockWood = (() => {
  const map = tex('wood_albedo_slimshi.jpg', { repeat: 1 });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const mk = (color, cedarTint) => {
    const m = new THREE.MeshStandardMaterial({ map, color, roughness: 0.84, metalness: 0 });
    applyCustomMap(m, 'map', 'shore_wet_weathered_cedar_plank_albedo_slimshi.jpg', {
      repeat: [1, 1],
      srgb: true,
      onApply: (mt) => { mt.color.setHex(cedarTint); }
    });
    applyLinearNormal(m, 'shore_wet_weathered_cedar_plank_normal_map_slimshi.jpg', [1, 1], 0.90);
    return m;
  };
  return [
    mk(0xc6b89e, 0xf0ebe0),
    mk(0xd2c4aa, 0xf7f2e7),
    mk(0xb5a48a, 0xe4dccd),
    mk(0xdcd0b6, 0xfaf6ee)
  ];
})();
const dockEdgeMat = (() => {
  const m = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg', { repeat: 1 }), color: 0xb39f84, roughness: 0.80 });
  applyCustomMap(m, 'map', 'prop_wooden_dock_wet_moss_edge_slimshi.jpg', {
    repeat: [1.2, 1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd9d1bd); }
  });
  applyCustomMap(m, 'bumpMap', 'prop_wooden_dock_wet_moss_edge_slimshi.jpg', {
    repeat: [1.2, 1], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.014; }
  });
  applyLinearNormal(m, 'shore_wet_weathered_cedar_plank_normal_map_slimshi.jpg', [1.4, 0.24], 0.92);
  return m;
})();

/* a timber member from a to b (a board on edge, or a round post), uv along its length */
function member(a, b, mat, { w = 0.05, h = 0.1, round = 0 } = {}) {
  const L = a.distanceTo(b);
  const geo = round ? new THREE.CylinderGeometry(round * 0.92, round, L, 10, 1) : new THREE.BoxGeometry(w, L, h);
  const uv = geo.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (round ? 0.6 : 0.25), uv.getY(k) * L * 0.9);
  const m = shadowed(new THREE.Mesh(geo, mat));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3().subVectors(b, a).normalize());
  return m;
}

export function fishingPlatform({ shoreZ = 0, width = 1.9, depth = 2.4, height = 0.32 } = {}) {
  const g = new THREE.Group();
  const rng = seeded(417);
  const front = shoreZ - depth * 0.62;
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2a26, roughness: 0.96 });

  const NB = 9, gap = 0.013, bw = (width - gap * (NB - 1)) / NB;
  for (let i = 0; i < NB; i++) {
    const x = -width / 2 + i * (bw + gap) + bw / 2;
    const geo = new RoundedBoxGeometry(bw, 0.048, depth, 2, 0.007);
    // Orientation-preserving (+90 deg, det > 0) per-board UV window onto Pack K6's 4-plank
    // horizontal cedar map so weathered cedar grain & knots run along each plank at 0.25m!
    const uv = geo.attributes.uv;
    const su = depth / 1.15, sv = 0.19;
    const ou = rng() * 2.0, ov = (i % 4) * 0.25 + 0.03;
    for (let k = 0; k < uv.count; k++) {
      const rawU = uv.getX(k), rawV = uv.getY(k);
      uv.setXY(k, (1 - rawV) * su + ou, rawU * sv + ov);
    }
    const m = shadowed(new THREE.Mesh(geo, dockWood[(rng() * dockWood.length) | 0]));
    m.position.set(x, height, front + depth / 2);
    m.rotation.z = (rng() - 0.5) * 0.006;
    g.add(m);
  }
  { const s = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), dark); s.rotation.x = -Math.PI / 2; s.position.set(0, height - 0.028, front + depth / 2); g.add(s); }
  for (const [x, z, w, d] of [[0, front + 0.02, width + 0.06, 0.075], [-width / 2 - 0.01, front + depth / 2, 0.07, depth], [width / 2 + 0.01, front + depth / 2, 0.07, depth]]) {
    const isFrontLip = Math.abs(z - (front + 0.02)) < 1e-4;
    const edgeMat = isFrontLip ? dockEdgeMat : dockWood[2];
    const trimGeo = new RoundedBoxGeometry(w, 0.055, d, 2, 0.008);
    if (!isFrontLip) {
      const tuv = trimGeo.attributes.uv;
      const tsu = d / 1.15;
      for (let k = 0; k < tuv.count; k++) {
        const rawU = tuv.getX(k), rawV = tuv.getY(k);
        tuv.setXY(k, (1 - rawV) * tsu, rawU * 0.16 + 0.54);
      }
    }
    const k = shadowed(new THREE.Mesh(trimGeo, edgeMat));
    k.position.set(x, height + 0.004, z); g.add(k);
  }
  /* The frame under the deck: three bearers across, a stringer down each side, round piles
     driven into the bed, and X-braces between the piles on every side so the deck cannot
     rack. The piles are dark with age and take a wet band and a green-brown film below the
     waterline from the shader (the same as the rocks), not a painted block. */
  const beamM = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg', { repeat: 1 }), color: 0x9c8c74, roughness: 0.90 });
  applyCustomMap(beamM, 'map', 'shore_wet_weathered_cedar_plank_albedo_slimshi.jpg', {
    repeat: [1, 1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd4c8b4); }
  });
  applyLinearNormal(beamM, 'shore_wet_weathered_cedar_plank_normal_map_slimshi.jpg', [1, 1], 0.86);
  const pileBase = new THREE.MeshStandardMaterial({ map: tex('wood_albedo_slimshi.jpg', { repeat: 1 }), normalMap: tex('wood_normal_slimshi.jpg', { srgb: false, repeat: 1 }), color: 0x766858, roughness: 0.9 });
  applyCustomMap(pileBase, 'map', 'weathered_dock_wood_slimshi.jpg', { repeat: [1, 2] });
  const pileM = wetRock(pileBase, { waterY: 0, wet: 0.22, moss: 0.0 });
  const braceM = wetRock(beamM, { waterY: 0, wet: 0.18, moss: 0.0 });
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const under = height - 0.05;
  for (const z of [front + 0.16, front + depth * 0.5, front + depth - 0.16]) {
    const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.09, 0.08), beamM));
    b.position.set(0, height - 0.075, z); g.add(b);
  }
  const px = [-width / 2 + 0.07, width / 2 - 0.07];
  const pz = [front + 0.13, front + depth * 0.5, front + depth - 0.13];
  const footY = height - 3.0;          // well below any bed the swims put a platform over
  for (const x of px) {
    g.add(member(V3(x, under - 0.06, pz[0]), V3(x, under - 0.06, pz[2]), beamM, { w: 0.05, h: 0.12 }));   // stringer
    for (const z of pz) {
      const pile = member(V3(x + (rng() - 0.5) * 0.01, footY, z), V3(x, under + 0.02, z), pileM, { round: 0.058 });
      g.add(pile);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 10), dark);
      cap.position.set(x, under + 0.022, z); g.add(cap);
    }
    // X-braces along each side, between consecutive piles, from under the stringer down
    // to 0.75 m below it (into the water on the lake side)
    for (let k = 0; k < pz.length - 1; k++) {
      const top = under - 0.14, bot = under - 0.9, off = Math.sign(x) * 0.075;
      g.add(member(V3(x + off, top, pz[k] + 0.04), V3(x + off, bot, pz[k + 1] - 0.04), braceM, { w: 0.03, h: 0.1 }));
      g.add(member(V3(x + off * 1.45, bot, pz[k] + 0.04), V3(x + off * 1.45, top, pz[k + 1] - 0.04), braceM, { w: 0.03, h: 0.1 }));
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 8), metal(0x55595c, 0.6));
      bolt.rotation.z = Math.PI / 2; bolt.position.set(x + off * 1.75, (top + bot) / 2, (pz[k] + pz[k + 1]) / 2); g.add(bolt);
    }
  }
  // and across the front and the back, between the two outer piles
  for (const z of [pz[0], pz[2]]) {
    const off = z === pz[0] ? -0.075 : 0.075, top = under - 0.14, bot = under - 0.9;
    g.add(member(V3(px[0] + 0.04, top, z + off), V3(px[1] - 0.04, bot, z + off), braceM, { w: 0.1, h: 0.03 }));
    g.add(member(V3(px[0] + 0.04, bot, z + off * 1.45), V3(px[1] - 0.04, top, z + off * 1.45), braceM, { w: 0.1, h: 0.03 }));
  }
  { // the wet front edge
    const c = document.createElement('canvas'); c.width = 32; c.height = 64;
    const x2 = c.getContext('2d');
    const gr = x2.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(18,20,16,0.55)'); gr.addColorStop(1, 'rgba(18,20,16,0)');
    x2.fillStyle = gr; x2.fillRect(0, 0, 32, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const wet = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.7), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.18, depthWrite: false }));
    wet.rotation.x = -Math.PI / 2; wet.position.set(0, height + 0.028, front + 0.35); g.add(wet);
  }

  // the seat box (钓箱) sits near the front of the platform, as in real tai-fishing, so open
  // water begins right below the angler's knees and the landing net clears the front plank lip
  const box = seatBox();
  box.position.set(0, height + 0.024, front + 0.44);   // feet on the boards, directly beneath seated hips
  g.add(box);
  const seatY = height + 0.44;

  const rest = new THREE.Group();
  const rm = metal(0x2d3236, 0.35);
  applyCustomMap(rm, 'map', 'prop_pole_turret_anodized_blue_gold', {
    repeat: [1.4, 1.4], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xd2d9e8); }
  });
  applyCustomMap(rm, 'bumpMap', 'prop_pole_turret_anodized_blue_gold', {
    repeat: [1.4, 1.4], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.010; }
  });
  const post = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8), rm));
  post.position.y = 0.25; post.rotation.x = 0.35;
  const fork = new THREE.Group();
  const f = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 16, Math.PI), metal(0x9aa0a4)));
  f.rotation.z = Math.PI; f.rotation.y = Math.PI / 2;
  fork.add(f); fork.position.set(0, 0.48, -0.1);
  rest.add(post, fork);
  rest.position.set(0.58, height, front + 0.22);
  g.add(rest);
  const restTip = new THREE.Vector3(0.58, height + 0.49, front + 0.12);

  const keep = new THREE.Group();
  const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.008, 6, 28), metal(0x6c7276)));
  ring.rotation.x = Math.PI / 2;
  const netMap = customCutoutAlphaTex('prop_keepnet_rubber_hex_ring_cutout', {
    size: 512, low: 8, high: 38, chromaWeight: 0.58, clampEdge: true
  });
  netMap.wrapS = netMap.wrapT = THREE.RepeatWrapping;
  netMap.repeat.set(2.8, 5.2);
  const netM = new THREE.MeshStandardMaterial({
    map: netMap, alphaMap: netMap, alphaTest: 0.34, side: THREE.DoubleSide,
    roughness: 0.88, color: 0x4e5c4f
  });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 1.4, 20, 6, true), netM);
  tube.position.y = -0.7;
  const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.4, 6), metal(0x3a3f43)));
  pole.position.set(-0.28, 0.25, 0.2); pole.rotation.x = -0.9;
  keep.add(ring, tube, pole);
  keep.position.set(width / 2 + 0.25, 0.04, front + 0.58);
  g.add(keep);

  const bowlMat = plastic(0x3f7d68, 0.5);
  applyCustomMap(bowlMat, 'map', 'prop_bait_bowl_frosted_graduated', {
    repeat: [1.1, 1.1], srgb: true,
    onApply: (mt) => { mt.color.setHex(0xe2efe8); mt.roughness = 0.62; }
  });
  applyCustomMap(bowlMat, 'bumpMap', 'prop_bait_bowl_frosted_graduated', {
    repeat: [1.1, 1.1], srgb: false,
    onApply: (mt) => { mt.bumpScale = 0.008; }
  });
  const bowl = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.06, 20, 1, true), bowlMat));
  bowl.material.side = THREE.DoubleSide;
  bowl.position.set(-0.62, height + 0.05, front + 0.48);
  const dough = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1 })));
  dough.scale.y = 0.25; dough.position.copy(bowl.position);
  g.add(bowl, dough);

  return { group: g, seatY, front, restTip, keepnet: keep, box, update: null };
}

/* A fishing seat box (钓箱) as sold: off-white moulded shell with a grey grip band, a dark
   padded lid with piping, a fold-down carry handle, recessed side handles, a rod-holder tube
   on one side and four screw feet. Its top (the cushion) is 0.42 m above its base. */
let seatBoxMaps = null;
function seatBoxTex() {
  if (seatBoxMaps) return seatBoxMaps;
  const shell = canvasTex(512, 256, (g, w, h) => {
    // moulded plastic: a faint mottle, a groove band, scuffs low down where it is kicked
    g.fillStyle = '#e6e8e3'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { const v = 220 + Math.random() * 25; g.fillStyle = `rgba(${v},${v},${v - 4},0.25)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#9aa1a3'; g.fillRect(0, h * 0.30, w, h * 0.12);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, h * 0.30, w, 3); g.fillRect(0, h * 0.42 - 3, w, 3);
    // the maker's plate on the front
    g.fillStyle = '#2f3a40'; g.fillRect(w * 0.08, h * 0.5, w * 0.22, h * 0.14);
    g.fillStyle = '#d8dcd6'; g.font = '700 26px sans-serif'; g.fillText('PRO', w * 0.12, h * 0.6);
    const grime = g.createLinearGradient(0, h, 0, h * 0.6);
    grime.addColorStop(0, 'rgba(70,64,52,0.45)'); grime.addColorStop(1, 'rgba(70,64,52,0)');
    g.fillStyle = grime; g.fillRect(0, h * 0.6, w, h * 0.4);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(80,76,70,${0.15 + Math.random() * 0.2})`; g.lineWidth = 1; const x = Math.random() * w, y = h * (0.55 + Math.random() * 0.45); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 6); g.stroke(); }
  });
  const pad = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2a3034'; g.fillRect(0, 0, w, h);
    // quilted stitching
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
    for (let x = 32; x < w; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let i = 0; i < 900; i++) { const v = 30 + Math.random() * 25; g.fillStyle = `rgba(${v},${v + 4},${v + 8},0.5)`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  });
  shell.userData.shared = pad.userData.shared = true;     // cached for the session
  seatBoxMaps = { shell, pad };
  return seatBoxMaps;
}
export function seatBox() {
  const T = seatBoxTex();
  const box = new THREE.Group();
  const shellM = new THREE.MeshPhysicalMaterial({ map: T.shell, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const shellGeo = new RoundedBoxGeometry(0.46, 0.34, 0.34, 4, 0.035);
  // wrap the shell texture round the sides: u along the perimeter, v up the height
  { const p = shellGeo.attributes.position, uv = shellGeo.attributes.uv;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const a = Math.atan2(z, x) / (Math.PI * 2) + 0.5; uv.setXY(k, a, (y + 0.17) / 0.34); } }
  const shell = shadowed(new THREE.Mesh(shellGeo, shellM)); shell.position.y = 0.2;
  const trimM = new THREE.MeshStandardMaterial({ color: 0x3b4448, roughness: 0.5 });
  const trim = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.035, 0.35, 2, 0.014), trimM)); trim.position.y = 0.385;
  const cushion = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.06, 0.32, 4, 0.026), new THREE.MeshStandardMaterial({ map: T.pad, roughness: 0.85 })));
  cushion.position.y = 0.425;
  const piping = new THREE.Mesh(new RoundedBoxGeometry(0.445, 0.012, 0.325, 2, 0.006), trimM); piping.position.y = 0.398;
  box.add(shell, trim, cushion, piping);
  // carry handle folded flat over the lid's back edge
  const handle = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.009, 6, 16, Math.PI), trimM));
  handle.rotation.x = -Math.PI / 2 + 0.12; handle.position.set(0, 0.39, 0.15); box.add(handle);
  // recessed side grips
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.035, 0.12, 2, 0.005), trimM);
    grip.position.set(s * 0.232, 0.29, 0); box.add(grip);
  }
  // rod-holder tube on the right side
  const tube = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 10, 1, true), trimM));
  tube.material = trimM; tube.position.set(0.255, 0.23, -0.1); box.add(tube);
  // adjustable feet
  const legM = metal(0x777b7f);
  for (const x of [-0.19, 0.19]) for (const z of [-0.13, 0.13]) {
    const l = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 8), legM));
    l.position.set(x, 0.02, z); box.add(l);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.008, 10), trimM);
    foot.position.set(x, 0.004, z); box.add(foot);
  }
  box.userData.top = 0.455;   // feet on the ground at y = 0
  return box;
}
