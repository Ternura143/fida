// Tokenise or syntax-check ES modules with acorn, for the pack-time public edit.
//   node jstok_slimshi.mjs tokens FILE...   -> JSON: {file: {tokens: [[kind, start, end]], comments: [[start, end, block]]}}
//   node jstok_slimshi.mjs check FILE...    -> JSON: {file: null | "error message"}
// Offsets are code points (Python string indices), not UTF-16 units.
// acorn is resolved from ACORN_DIR (the release cache), never from the game folder.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(path.join(process.env.ACORN_DIR || '.', 'noop.js'));
const acorn = require('acorn');
const [mode, ...files] = process.argv.slice(2);
const opts = { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true };
const out = {};

function cpIndex(src) {
  // utf16 index -> code point index (identity unless the file has astral characters)
  if (!/[\uD800-\uDBFF]/.test(src)) return (i) => i;
  const map = new Int32Array(src.length + 1);
  let cp = 0;
  for (let i = 0; i < src.length; i++) {
    map[i] = cp;
    const c = src.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < src.length) { map[i + 1] = cp; i++; }
    cp++;
  }
  map[src.length] = cp;
  return (i) => map[i];
}

for (const f of files) {
  const src = readFileSync(f, 'utf8');
  if (mode === 'check') {
    try { acorn.parse(src, opts); out[f] = null; } catch (e) { out[f] = String(e.message); }
    continue;
  }
  const at = cpIndex(src);
  const comments = [];
  const tokens = [];
  const tk = acorn.tokenizer(src, { ...opts, onComment: (block, _t, s, e) => comments.push([at(s), at(e), block]) });
  for (const t of tk) {
    const l = t.type.label;
    const kind = l === 'string' ? 'string' : l === 'template' ? 'template' : l === 'name' ? 'name'
      : l === 'privateId' ? 'name' : l === 'regexp' ? 'regexp' : t.type.keyword ? 'keyword' : 'punct';
    tokens.push([kind, at(t.start), at(t.end)]);
  }
  out[f] = { tokens, comments };
}
process.stdout.write(JSON.stringify(out));
