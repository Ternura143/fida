#!/bin/sh
# Desktop builds (Electron) of the public edition, for Steam or a plain download.
#
#   sh release_slimshi/desktop_slimshi/build_desktop_slimshi.sh [OUT] ["linux win32"]
#
# OUT defaults to /root/.cache/fida_release_cache_slimshi/desktop_build_slimshi. Writes:
#   OUT/dist/<Product>-linux-x64/    and OUT/dist/<Product>-win32-x64/   (what a Steam depot uploads)
#   OUT/<stem>_linux_x64_<date>_slimshi.zip, OUT/<stem>_win_x64_<date>_slimshi.zip
# Electron, the packager and the Electron downloads live in the cache folder, never in the game folder.
# The Windows build is cross-built on Linux (no wine needed: the packager edits the .exe with resedit);
# it has not been run on Windows.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
GAME=$(cd "$HERE/../.." && pwd)
CACHE=${FIDA_RELEASE_CACHE:-/root/.cache/fida_release_cache_slimshi}
OUT=${1:-$CACHE/desktop_build_slimshi}
PLATFORMS=${2:-linux win32}
ELECTRON_VERSION=45.6.1
NM=$CACHE/npm_slimshi/node_modules
export electron_config_cache="$CACHE/electron_dl_slimshi"
export ELECTRON_SKIP_BINARY_DOWNLOAD=1

# 1. tools, once
if [ ! -x "$NM/.bin/electron-packager" ]; then
  mkdir -p "$CACHE/npm_slimshi"
  [ -f "$CACHE/npm_slimshi/package.json" ] || echo '{"name":"release-cache-slimshi","private":true}' > "$CACHE/npm_slimshi/package.json"
  (cd "$CACHE/npm_slimshi" && npm install --no-audit --no-fund acorn@8.19.0 electron@$ELECTRON_VERSION @electron/packager@20.3.1)
fi

# 2. the public build, desktop flavour (font subset, WebP images, no web worker, no portal hooks)
rm -rf "$OUT/pack" "$OUT/app"
mkdir -p "$OUT"
python3 "$GAME/tools_slimshi/pack_slimshi.py" "$OUT/pack" --public --desktop --webp --no-zip
eval "$(python3 - "$GAME/release_slimshi/public_names_slimshi.json" <<'PY'
import json, re, sys
e = json.load(open(sys.argv[1], encoding='utf-8'))['edition']
print(f"FOLDER='{e['folder']}'; STEM='{e['file_stem']}'; PRODUCT='{re.sub(r'[^A-Za-z0-9 ]', '', e['title_en'])}'")
PY
)"

# 3. stage the app: main process, optional Steam bridge, icon, package.json, and the game
mkdir -p "$OUT/app"
cp -a "$OUT/pack/$FOLDER" "$OUT/app/game_slimshi"
cp "$HERE/main_slimshi.js" "$HERE/steam_slimshi.js" "$HERE/preload_slimshi.js" "$OUT/app/"
cp "$GAME/release_slimshi/web_slimshi/icons_slimshi/icon_512_slimshi.png" "$OUT/app/icon_slimshi.png"
python3 - "$HERE/package_slimshi.json" "$GAME/release_slimshi/public_names_slimshi.json" "$OUT/app/package.json" <<'PY'
import json, re, sys
tpl = open(sys.argv[1]).read()
e = json.load(open(sys.argv[2], encoding='utf-8'))['edition']
product = re.sub(r'[^A-Za-z0-9 ]', '', e['title_en'])
out = (tpl.replace('__NAME__', re.sub(r'[^a-z0-9]+', '-', product.lower()).strip('-'))
          .replace('__PRODUCT__', product).replace('__DESCRIPTION__', e['description_en'])
          .replace('__AUTHOR__', 'TBD (the publisher)'))
json.loads(out)
open(sys.argv[3], 'w').write(out)
PY

# 4. package each platform, then zip it
DATE=$(date +%Y%m%d)
for P in $PLATFORMS; do
  ICON="$GAME/release_slimshi/web_slimshi/icons_slimshi/icon_512_slimshi.png"
  [ "$P" = win32 ] && ICON="$GAME/release_slimshi/web_slimshi/icons_slimshi/icon_slimshi.ico"
  "$NM/.bin/electron-packager" "$OUT/app" "$PRODUCT" --platform="$P" --arch=x64 \
    --electron-version=$ELECTRON_VERSION --out="$OUT/dist" --overwrite --asar --executable-name="$STEM" \
    --icon="$ICON" --app-version=0.1.0 --download.cacheRoot="$CACHE/electron_dl_slimshi"
  TAG=$P; [ "$P" = win32 ] && TAG=win
  python3 - "$OUT/dist/$PRODUCT-$P-x64" "$OUT/${STEM}_${TAG}_x64_${DATE}_slimshi.zip" <<'PY'
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for root, dirs, files in os.walk(src):
        for n in sorted(files):
            p = os.path.join(root, n)
            info = zipfile.ZipInfo.from_file(p, os.path.join(os.path.basename(src), os.path.relpath(p, src)))
            info.compress_type = zipfile.ZIP_DEFLATED
            with open(p, 'rb') as f:
                z.writestr(info, f.read())
print(dst, os.path.getsize(dst) // 1000000, 'MB')
PY
done
echo "builds in $OUT/dist"
