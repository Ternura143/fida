// Fetch CC0 scanned assets from Poly Haven and prepare them for the game.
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
const scan = path.join(out, 'scan');
fs.mkdirSync(dl, { recursive: true });
fs.mkdirSync(scan, { recursive: true });

// id -> resolution; the game samples these in world space, so 1k is plenty except for the big ground ones
const TEXTURES = {
  forest_ground_04: '2k', brown_mud_leaves_01: '1k', river_small_rocks: '1k', coast_sand_01: '1k',
  snow_02: '2k', rock_face_03: '1k', mossy_rock: '1k', lichen_rock: '1k', seaside_rock: '1k',
  bark_willow: '1k', pine_bark: '1k', rough_wood: '1k', weathered_peeling_timber: '1k',
  aerial_grass_rock: '1k', gravel_ground_01: '1k', dry_river_pebbles: '1k',
  leafy_grass: '2k', sparse_grass: '1k', grass_path_2: '1k', concrete_moss: '1k', mud_cracked_dry_riverbed_002: '1k',
  // clothing and gear
  bi_stretch: '1k', cotton_jersey: '1k', rough_linen: '1k', knitted_fleece: '1k', fabric_leather_02: '1k', polar_fleece: '1k', waffle_pique_cotton: '1k', denim_fabric: '1k', caban: '1k'
};
// id -> triangle budget after simplification
const MODELS = {
  boulder_01: 6000, rock_moss_set_01: 9000, rock_moss_set_02: 9000, rock_07: 4000, rock_09: 4000, stone_01: 3000,
  coast_rocks_01: 14000, coast_rocks_02: 14000, coastal_cliff_02: 18000,
  dead_tree_trunk: 6000, tree_stump_01: 4000, fern_02: 3000, wooden_bucket_01: 2000, folding_wooden_stool: 2500,
  modular_wooden_pier: 8000, rubber_boots: 4000, fishermans_hat: 2500, wooden_crate_01: 1500
};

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
fs.writeFileSync(path.join(scan, 'LICENSE_slimshi.txt'), 'All files in this folder are derived from Poly Haven assets (https://polyhaven.com), licensed CC0 1.0 (public domain). Resized and simplified for real-time use.\n');
