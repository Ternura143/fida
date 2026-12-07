#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base https://your-prod.vercel.app

Options:
  --api-base URL      Live Vercel/Neon API origin used by bundled mobile builds.
  --cache DIR         Working cache root. Default: $HOME/Library/Caches/fida_native_slimshi
  --artifacts DIR     Output artifact directory. Default: <cache>/mobile_artifacts_slimshi
  --android-only      Skip iOS project creation/build.
  --ios-only          Skip Android project creation/build.
  --help              Show this help.
EOF
}

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
CACHE="${FIDA_NATIVE_CACHE_SLIMSHI:-$HOME/Library/Caches/fida_native_slimshi}"
ARTIFACTS=""
API_BASE="${FIDA_API_BASE_SLIMSHI:-}"
BUILD_ANDROID=1
BUILD_IOS=1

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
    --android-only)
      BUILD_IOS=0
      shift
      ;;
    --ios-only)
      BUILD_ANDROID=0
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

ARTIFACTS="${ARTIFACTS:-$CACHE/mobile_artifacts_slimshi}"
STAGE_ROOT="$CACHE/mobile_stage_slimshi"
WEB_STAGE="$STAGE_ROOT/web_slimshi"
WORKSPACE="$STAGE_ROOT/capacitor_workspace_slimshi"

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
  inject_bridge "$WEB_STAGE/index.html"
}

inject_bridge() {
  local html_path="$1"
  python3 - "$html_path" "$API_BASE" <<'PY'
import json
import sys
from pathlib import Path

html_path = Path(sys.argv[1])
api_base = sys.argv[2].rstrip("/")
html = html_path.read_text(encoding="utf-8")
snippet = (
    "<script>"
    f"window.__FIDA_API_BASE_SLIMSHI = {json.dumps(api_base)};"
    "window.__FIDA_FORCE_API_REWRITE_SLIMSHI = true;"
    "window.__FIDA_NATIVE_CHANNEL_SLIMSHI = 'capacitor';"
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

prepare_workspace() {
  rm -rf "$WORKSPACE"
  mkdir -p "$WORKSPACE"
  rsync -a "$WEB_STAGE/" "$WORKSPACE/web_slimshi/"
  cp "$HERE/capacitor.config_slimshi.json" "$WORKSPACE/capacitor.config.json"

  cat >"$WORKSPACE/package.json" <<'EOF'
{
  "name": "fida-mobile-capacitor-slimshi",
  "private": true,
  "version": "0.1.0",
  "dependencies": {
    "@capacitor/android": "^6.2.0",
    "@capacitor/app": "^6.0.1",
    "@capacitor/cli": "^6.2.0",
    "@capacitor/core": "^6.2.0",
    "@capacitor/haptics": "^6.0.1",
    "@capacitor/ios": "^6.2.0",
    "@capacitor/splash-screen": "^6.0.1",
    "@capacitor/status-bar": "^6.0.1"
  }
}
EOF
}

patch_android() {
  local android_dir="$WORKSPACE/android"
  [ -d "$android_dir" ] || return 0

  python3 - "$android_dir/app/src/main/AndroidManifest.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET

manifest_path = sys.argv[1]
ns = {"android": "http://schemas.android.com/apk/res/android"}
ET.register_namespace("android", ns["android"])
tree = ET.parse(manifest_path)
root = tree.getroot()
app = root.find("application")
activity = app.find("activity")
if activity is not None:
    activity.set("{%s}screenOrientation" % ns["android"], "fullUser")
    activity.set("{%s}hardwareAccelerated" % ns["android"], "true")
    activity.set("{%s}resizeableActivity" % ns["android"], "true")
tree.write(manifest_path, encoding="utf-8", xml_declaration=True)
PY

  python3 - "$android_dir/app/src/main" <<'PY'
import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
candidates = list(root.rglob("MainActivity.java")) + list(root.rglob("MainActivity.kt"))
if not candidates:
    raise SystemExit(0)
target = candidates[0]
text = target.read_text(encoding="utf-8")
package_match = re.search(r"^\s*package\s+([A-Za-z0-9_.]+)", text, re.M)
package_line = f"package {package_match.group(1)}" if package_match else ""

if target.suffix == ".java":
    lines = []
    if package_line:
        lines.extend([package_line + ";", ""])
    lines.extend(
        [
            "import android.os.Bundle;",
            "import androidx.core.view.WindowCompat;",
            "import androidx.core.view.WindowInsetsCompat;",
            "import androidx.core.view.WindowInsetsControllerCompat;",
            "import com.getcapacitor.BridgeActivity;",
            "",
            "public class MainActivity extends BridgeActivity {",
            "  @Override",
            "  public void onCreate(Bundle savedInstanceState) {",
            "    super.onCreate(savedInstanceState);",
            "    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);",
            "    hideSystemBars();",
            "  }",
            "",
            "  @Override",
            "  public void onWindowFocusChanged(boolean hasFocus) {",
            "    super.onWindowFocusChanged(hasFocus);",
            "    if (hasFocus) hideSystemBars();",
            "  }",
            "",
            "  private void hideSystemBars() {",
            "    WindowInsetsControllerCompat controller =",
            "        new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());",
            "    controller.hide(WindowInsetsCompat.Type.systemBars());",
            "    controller.setSystemBarsBehavior(",
            "        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);",
            "  }",
            "}",
            "",
        ]
    )
    target.write_text(
        "\n".join(lines),
        encoding="utf-8",
    )
else:
    lines = []
    if package_line:
        lines.extend([package_line, ""])
    lines.extend(
        [
            "import android.os.Bundle",
            "import androidx.core.view.WindowCompat",
            "import androidx.core.view.WindowInsetsCompat",
            "import androidx.core.view.WindowInsetsControllerCompat",
            "import com.getcapacitor.BridgeActivity",
            "",
            "class MainActivity : BridgeActivity() {",
            "    override fun onCreate(savedInstanceState: Bundle?) {",
            "        super.onCreate(savedInstanceState)",
            "        WindowCompat.setDecorFitsSystemWindows(window, false)",
            "        hideSystemBars()",
            "    }",
            "",
            "    override fun onWindowFocusChanged(hasFocus: Boolean) {",
            "        super.onWindowFocusChanged(hasFocus)",
            "        if (hasFocus) hideSystemBars()",
            "    }",
            "",
            "    private fun hideSystemBars() {",
            "        val controller = WindowInsetsControllerCompat(window, window.decorView)",
            "        controller.hide(WindowInsetsCompat.Type.systemBars())",
            "        controller.systemBarsBehavior =",
            "            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE",
            "    }",
            "}",
            "",
        ]
    )
    target.write_text(
        "\n".join(lines),
        encoding="utf-8",
    )
PY
}

patch_ios() {
  local ios_dir="$WORKSPACE/ios/App/App"
  [ -d "$ios_dir" ] || return 0

  python3 - "$ios_dir/Info.plist" <<'PY'
import plistlib
import sys
from pathlib import Path

info_path = Path(sys.argv[1])
with info_path.open("rb") as fh:
    data = plistlib.load(fh)
data["UIRequiresFullScreen"] = True
data["UIViewControllerBasedStatusBarAppearance"] = True
data["UISupportedInterfaceOrientations"] = [
    "UIInterfaceOrientationPortrait",
    "UIInterfaceOrientationPortraitUpsideDown",
    "UIInterfaceOrientationLandscapeLeft",
    "UIInterfaceOrientationLandscapeRight"
]
data["UISupportedInterfaceOrientations~ipad"] = [
    "UIInterfaceOrientationPortrait",
    "UIInterfaceOrientationPortraitUpsideDown",
    "UIInterfaceOrientationLandscapeLeft",
    "UIInterfaceOrientationLandscapeRight"
]
with info_path.open("wb") as fh:
    plistlib.dump(data, fh)
PY
}

install_and_sync() {
  (
    cd "$WORKSPACE"
    npm install --no-audit --no-fund
    if [ "$BUILD_IOS" -eq 1 ] && [ ! -d ios ]; then
      npx cap add ios
    fi
    if [ "$BUILD_ANDROID" -eq 1 ] && [ ! -d android ]; then
      npx cap add android
    fi
    if [ "$BUILD_IOS" -eq 1 ]; then
      npx cap sync ios
    fi
    if [ "$BUILD_ANDROID" -eq 1 ]; then
      npx cap sync android
    fi
  )
}

build_android() {
  [ "$BUILD_ANDROID" -eq 1 ] || return 0
  [ -d "$WORKSPACE/android" ] || return 0
  (
    cd "$WORKSPACE/android"
    ./gradlew assembleDebug
  )
  mkdir -p "$ARTIFACTS/android_apk_slimshi"
  rsync -a "$WORKSPACE/android/app/build/outputs/apk/" "$ARTIFACTS/android_apk_slimshi/"
}

build_ios() {
  [ "$BUILD_IOS" -eq 1 ] || return 0
  [ -d "$WORKSPACE/ios/App" ] || return 0
  mkdir -p "$ARTIFACTS/ios_project_slimshi"
  rsync -a "$WORKSPACE/ios/App/" "$ARTIFACTS/ios_project_slimshi/App/"
  if command -v xcodebuild >/dev/null 2>&1; then
    mkdir -p "$ARTIFACTS/ios_build_slimshi"
    (
      cd "$WORKSPACE/ios/App"
      xcodebuild \
        -workspace App.xcworkspace \
        -scheme App \
        -configuration Release \
        -destination generic/platform=iOS \
        -derivedDataPath "$ARTIFACTS/ios_build_slimshi/DerivedData" \
        CODE_SIGNING_ALLOWED=NO \
        build
    )
  else
    echo "[mobile_slimshi] xcodebuild not found; copied the iOS Xcode project only." >&2
  fi
}

sync_web_stage
prepare_workspace
install_and_sync
patch_android
patch_ios

if [ "$BUILD_ANDROID" -eq 1 ]; then
  build_android
fi

if [ "$BUILD_IOS" -eq 1 ]; then
  build_ios
fi

cat <<EOF
[mobile_slimshi] complete
  api base:  $API_BASE
  stage:     $WEB_STAGE
  workspace: $WORKSPACE
  artifacts: $ARTIFACTS
EOF
