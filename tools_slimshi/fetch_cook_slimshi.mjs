// Fetch the kitchen's CC0 assets from Poly Haven (rooms, props, light probes) for the cook scene.
// node fetch_assets_slimshi.mjs <download_dir> <game_assets_dir>
// Downloads go to download_dir (untrusted); processed outputs go to game_assets_dir/scan.
// Textures: diffuse + GL normal + ARM (AO/rough/metal), resized and re-encoded as JPEG.
// Models: glTF 1k variant, welded, simplified to a triangle budget, textures resized, written as .glb.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, dedup, prune, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [dl, out] = process.argv.slice(2);
const scan = path.join(out, 'cook_slimshi');
fs.mkdirSync(dl, { recursive: true });
fs.mkdirSync(scan, { recursive: true });

// the kitchens' surfaces: walls, splashbacks and counters, seen at half a metre to two metres
const TEXTURES = {
  rosewood_veneer1: '1k', long_white_tiles: '1k', dirty_tiles: '1k', red_bricks_04: '1k', wood_table_worn: '1k',
  worn_plaster_wall: '1k', terrazzo_tiles: '1k', marble_01: '1k', kitchen_wood: '1k', granite_tile_04: '1k'
};
// background props, out of focus most of the time: a modest budget each
const MODELS = {
  chinese_screen_panels: 6000, antique_ceramic_vase_01: 3000, tea_set_01: 5000, food_ginger_01: 2500,
  small_lpg_tank: 3000, plastic_crate_01: 3000, plastic_monobloc_chair_01: 3000, caged_hanging_light: 2500, rollershutter_door: 2000, metal_stool_01: 3000,
  ceramic_pot: 3500, wicker_basket_01: 5000, wooden_stool_01: 2500, wooden_lantern_01: 3000, wooden_spoon: 1200,
  steel_frame_shelves_01: 2500, modern_ceiling_lamp_01: 2000, lemon: 1500, food_lime_01: 1500, wooden_cutting_board: 2000
};
// light probes: what a glossy plate, a sauce and a steel pan see of the room
const HDRIS = ['warm_restaurant', 'fireplace', 'newman_cafeteria'];

async function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return file;
    } catch (e) { if (attempt === 2) throw e; await new Promise((res) => setTimeout(res, 1500)); }
  }
}
const api = async (id) => (await fetch(`https://api.polyhaven.com/files/${id}`)).json();

async function texture(id, res) {
  const f = await api(id);
  const want = { diff: f.Diffuse, nor: f.nor_gl, arm: f.arm };
  for (const [k, v] of Object.entries(want)) {
    if (!v || !v[res]) { console.log('  skip', id, k); continue; }
    const src = v[res].jpg ? v[res].jpg.url : v[res].png.url;
    const raw = await get(src, path.join(dl, `${id}_${k}_${res}${path.extname(src)}`));
    const size = res === '2k' ? 2048 : 1024;
    await sharp(raw).resize(size, size, { fit: 'fill' }).jpeg({ quality: k === 'nor' ? 92 : 86, mozjpeg: true })
      .toFile(path.join(scan, `${id}_${k}_slimshi.jpg`));
  }
  console.log('tex', id);
}

async function model(id, budget) {
  const f = await api(id);
  const g = f.gltf && (f.gltf['1k'] || f.gltf['2k']);
  if (!g) { console.log('  no gltf', id); return; }
  const dir = path.join(dl, id); fs.mkdirSync(path.join(dir, 'textures'), { recursive: true });
  const gltfFile = await get(g.gltf.url, path.join(dir, `${id}.gltf`));
  for (const [rel, inc] of Object.entries(g.gltf.include || {})) await get(inc.url, path.join(dir, rel));
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(gltfFile);
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  const ratio = Math.min(1, budget / Math.max(1, tris));
  await doc.transform(
    dedup(), weld({ tolerance: 0.0001 }),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: Number(process.env.SIMPLIFY_ERROR || 0.002) }),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [1024, 1024], quality: 85 })
  );
  let after = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) after += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  const outFile = path.join(scan, `${id}_slimshi.glb`);
  await io.write(outFile, doc);
  console.log('model', id, Math.round(tris), '->', Math.round(after), 'tris', (fs.statSync(outFile).size / 1e6).toFixed(2), 'MB');
}

const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
for (const [id, res] of Object.entries(TEXTURES)) if (!only || only.has(id)) { try { await texture(id, res); } catch (e) { console.log('FAIL tex', id, e.message); } }
for (const [id, b] of Object.entries(MODELS)) if (!only || only.has(id)) { try { await model(id, b); } catch (e) { console.log('FAIL model', id, e.message); } }
for (const id of HDRIS) if (!only || only.has(id)) {
  try {
    const f = await api(id);
    await get(f.hdri['1k'].hdr.url, path.join(scan, `${id}_1k_slimshi.hdr`));
    console.log('hdri', id, (fs.statSync(path.join(scan, `${id}_1k_slimshi.hdr`)).size / 1e6).toFixed(2), 'MB');
  } catch (e) { console.log('FAIL hdri', id, e.message); }
}
fs.writeFileSync(path.join(scan, 'LICENSE_slimshi.txt'), 'All files in this folder are derived from Poly Haven assets (https://polyhaven.com), licensed CC0 1.0 (public domain). Resized and simplified for real-time use.\n');
