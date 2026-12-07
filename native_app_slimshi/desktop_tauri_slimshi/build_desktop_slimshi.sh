#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash native_app_slimshi/desktop_tauri_slimshi/build_desktop_slimshi.sh --api-base https://your-prod.vercel.app

Options:
  --api-base URL      Live Vercel/Neon API origin used by bundled desktop builds.
  --cache DIR         Working cache root. Default: $HOME/Library/Caches/fida_native_slimshi
  --artifacts DIR     Output artifact directory. Default: <cache>/desktop_artifacts_slimshi
  --tauri-only        Skip the Electron fallback builder.
  --help              Show this help.
EOF
}

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
CACHE="${FIDA_NATIVE_CACHE_SLIMSHI:-$HOME/Library/Caches/fida_native_slimshi}"
ARTIFACTS=""
API_BASE="${FIDA_API_BASE_SLIMSHI:-}"
TAURI_ONLY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --api-base)
      API_BASE="${2:-}"
      shift 2
      ;;
    --cache)
      CACHE="${2:-}"
      shift 2
      ;;
    --artifacts)
      ARTIFACTS="${2:-}"
      shift 2
      ;;
    --tauri-only)
      TAURI_ONLY=1
      shift
      ;;
    --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

API_BASE="${API_BASE%/}"
if [ -z "$API_BASE" ]; then
  echo "Missing API base. Pass --api-base https://your-prod.vercel.app or export FIDA_API_BASE_SLIMSHI." >&2
  exit 1
fi

ARTIFACTS="${ARTIFACTS:-$CACHE/desktop_artifacts_slimshi}"
STAGE_ROOT="$CACHE/desktop_stage_slimshi"
WEB_STAGE="$STAGE_ROOT/web_slimshi"
TAURI_WORKSPACE="$STAGE_ROOT/tauri_workspace_slimshi"
ELECTRON_SCRIPT="$HERE/build_electron_dmg_exe_slimshi.mjs"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

require_cmd rsync
require_cmd python3
require_cmd node
require_cmd npm

mkdir -p "$CACHE" "$ARTIFACTS"

sync_web_stage() {
  rm -rf "$WEB_STAGE"
  mkdir -p "$WEB_STAGE"
  local item
  for item in index.html assets_slimshi css_slimshi fonts_slimshi js_slimshi vendor_slimshi labs_slimshi; do
    rsync -a "$ROOT/$item" "$WEB_STAGE/"
  done
  inject_bridge "$WEB_STAGE/index.html" "desktop"
}

inject_bridge() {
  local html_path="$1"
  local channel_tag="$2"
  python3 - "$html_path" "$API_BASE" "$channel_tag" <<'PY'
import json
import sys
from pathlib import Path

html_path = Path(sys.argv[1])
api_base = sys.argv[2].rstrip("/")
channel_tag = sys.argv[3]
html = html_path.read_text(encoding="utf-8")
snippet = (
    "<script>"
    f"window.__FIDA_API_BASE_SLIMSHI = {json.dumps(api_base)};"
    "window.__FIDA_FORCE_API_REWRITE_SLIMSHI = true;"
    f"window.__FIDA_NATIVE_CHANNEL_SLIMSHI = {json.dumps(channel_tag)};"
    "</script>\n"
    "<script src=\"./js_slimshi/appbridge_slimshi.js\"></script>\n"
)
needle = '<script type="module" src="./js_slimshi/main_slimshi.js"></script>'
if snippet in html:
    raise SystemExit(0)
if needle in html:
    html = html.replace(needle, snippet + needle, 1)
elif "</body>" in html:
    html = html.replace("</body>", snippet + "</body>", 1)
else:
    html += "\n" + snippet
html_path.write_text(html, encoding="utf-8")
PY
}

write_icon_png() {
  local out_png="$1"
  python3 - "$out_png" <<'PY'
import binascii
import struct
import sys
import zlib

out = sys.argv[1]
w = h = 512
rows = []
for y in range(h):
    row = bytearray([0])
    for x in range(w):
        cx = x - w / 2.0
        cy = y - h / 2.0
        r = (cx * cx + cy * cy) ** 0.5 / (w * 0.52)
        edge = max(0.0, min(1.0, 1.0 - r))
        red = int(10 + 16 * edge)
        green = int(28 + 144 * edge)
        blue = int(36 + 170 * edge)
        if abs(cx) < 15:
          red, green, blue = 236, 242, 242
        if cy > -38 and cy < 58 and cx > -178 and cx < 140 and (cy + 0.26 * cx) > -10 and (cy - 0.31 * cx) < 54:
          red, green, blue = 217, 192, 138
        if (cx + 140) ** 2 + (cy + 14) ** 2 < 13 ** 2:
          red, green, blue = 11, 23, 28
        row.extend((red, green, blue, 255))
    rows.append(bytes(row))
raw = b"".join(rows)

def chunk(name, data):
    return (
        struct.pack(">I", len(data)) +
        name +
        data +
        struct.pack(">I", binascii.crc32(name + data) & 0xFFFFFFFF)
    )

png = b"\x89PNG\r\n\x1a\n"
png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
png += chunk(b"IDAT", zlib.compress(raw, 9))
png += chunk(b"IEND", b"")
with open(out, "wb") as fh:
    fh.write(png)
PY
}

prepare_tauri_workspace() {
  rm -rf "$TAURI_WORKSPACE"
  mkdir -p "$TAURI_WORKSPACE/src-tauri/src" "$TAURI_WORKSPACE/src-tauri/icons"
  rsync -a "$WEB_STAGE/" "$TAURI_WORKSPACE/web_slimshi/"
  cp "$HERE/tauri.conf_slimshi.json" "$TAURI_WORKSPACE/src-tauri/tauri.conf.json"

  cat >"$TAURI_WORKSPACE/package.json" <<'EOF'
{
  "name": "fida-native-tauri-slimshi",
  "private": true,
  "version": "0.1.0",
  "devDependencies": {
    "@tauri-apps/cli": "^2.1.0"
  }
}
EOF

  cat >"$TAURI_WORKSPACE/src-tauri/Cargo.toml" <<'EOF'
[package]
name = "fida_native_slimshi"
version = "0.1.0"
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }
EOF

  cat >"$TAURI_WORKSPACE/src-tauri/build.rs" <<'EOF'
fn main() {
    tauri_build::build()
}
EOF

  cat >"$TAURI_WORKSPACE/src-tauri/src/main.rs" <<'EOF'
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.maximize();
                let _ = window.set_focus();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running fida native slimshi");
}
EOF

  write_icon_png "$TAURI_WORKSPACE/src-tauri/icons/source.png"
}

build_tauri() {
  if ! command -v cargo >/dev/null 2>&1 || ! command -v rustup >/dev/null 2>&1; then
    echo "[desktop_slimshi] cargo/rustup not found; skipping Tauri and keeping Electron fallback available." >&2
    return 0
  fi

  prepare_tauri_workspace
  (
    cd "$TAURI_WORKSPACE"
    npm install --no-audit --no-fund
    npx tauri icon src-tauri/icons/source.png
    npx tauri build --config src-tauri/tauri.conf.json
  )

  mkdir -p "$ARTIFACTS/tauri_bundle_slimshi"
  if [ -d "$TAURI_WORKSPACE/src-tauri/target/release/bundle" ]; then
    rsync -a "$TAURI_WORKSPACE/src-tauri/target/release/bundle/" "$ARTIFACTS/tauri_bundle_slimshi/"
  fi
}

build_electron_fallback() {
  node "$ELECTRON_SCRIPT" \
    --api-base "$API_BASE" \
    --cache "$CACHE" \
    --artifacts "$ARTIFACTS/electron_bundle_slimshi"
}

sync_web_stage
build_tauri

if [ "$TAURI_ONLY" -eq 0 ]; then
  build_electron_fallback
fi

cat <<EOF
[desktop_slimshi] complete
  api base:  $API_BASE
  stage:     $WEB_STAGE
  artifacts: $ARTIFACTS
EOF
