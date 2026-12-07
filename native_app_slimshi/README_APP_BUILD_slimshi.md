# Fida Native App Build Slimshi

这套隔离目录专门负责把当前 `fida/` 静态网页游戏包装成可安装的原生客户端，同时保持与线上 `/api/*` 云存档 / 排行榜 / 社交服互通。

## 目标

- 桌面端：
  - `Tauri` 正式原生壳，优先产出更轻的 `macOS .dmg` / `Windows nsis`
  - `Electron` 免 Rust 备选，一行命令直接打 `dmg` 与 Windows `exe/portable`
- 移动端：
  - `Capacitor` 壳生成 `iOS Xcode` 工程
  - `Android .apk`（默认 debug APK，可直接侧载验机）
- 手机浏览器：
  - `js_slimshi/appbridge_slimshi.js` 统一识别普通浏览器 / PWA / Tauri / Electron / Capacitor
  - 在手机 Safari / Chrome / 微信中提供“添加到主屏幕 / 在默认浏览器打开”的轻提示 API

## 设计原则

- 不碰主站源码入口，只在构建时复制静态资源到临时工作区。
- 构建时把 `window.__FIDA_API_BASE_SLIMSHI` 注入复制后的 `index.html`，并通过 `appbridge_slimshi.js` 透明重写 `/api/*` 请求到线上 Vercel/Neon。
- 所有静态资源随包内置，首开读本地 SSD / 手机闪存，避免首屏等待远端资源。
- 原仓库中新增的 Vercel 忽略规则已包含 `native_app_slimshi`，不会把原生包装脚本带进网页部署体积。

## 运行前准备

至少需要：

- `node` / `npm`
- `python3`
- `rsync`

额外可选：

- `cargo` + `rustup`：用于 `Tauri`
- `xcodebuild` + CocoaPods：用于 iOS 工程同步 / 编译
- Android SDK + Java：用于 `Android APK`

所有脚本都要求明确提供线上 API 根地址，例如：

```bash
export FIDA_API_BASE_SLIMSHI="https://your-prod.vercel.app"
```

## 桌面端

### 方案 A：Tauri 主方案 + Electron 兜底

```bash
bash native_app_slimshi/desktop_tauri_slimshi/build_desktop_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```

行为：

- 复制 `index.html`、`assets_slimshi`、`css_slimshi`、`fonts_slimshi`、`js_slimshi`、`vendor_slimshi`、`labs_slimshi`
- 自动注入 `appbridge_slimshi.js`
- 若本机有 Rust 环境，则先生成 Tauri 安装包
- 若未加 `--tauri-only`，随后自动调用 Electron 备选打包

### 方案 B：纯 Electron 免 Rust 快速打包

```bash
node native_app_slimshi/desktop_tauri_slimshi/build_electron_dmg_exe_slimshi.mjs --api-base "$FIDA_API_BASE_SLIMSHI"
```

适合：

- 机主只有 Node 环境
- 想优先在 macOS 上直接拉出 `dmg`
- 想尝试在 macOS 上顺手做 Windows `nsis/portable exe` 备选件

说明：

- macOS 上 Electron 的 Windows 交叉打包属于 best effort；脚本会直接请求 `nsis + portable`。
- 即使某些主机缺少完整交叉链路，至少仍能稳定得到本机平台的安装产物与 staged app。

## 移动端

```bash
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```

默认行为：

- 生成 `Capacitor` 工作区
- 同步 iOS / Android 原生工程
- Android 直接执行 `assembleDebug`，产出可侧载 `.apk`
- iOS 复制完整 `Xcode` 工程；若当前机器有 `xcodebuild`，再做一次免签名 Release 编译验证

可选参数：

```bash
--android-only
--ios-only
```

移动壳已自动处理：

- 沉浸式状态栏 / System Bars 隐藏
- 横竖屏自适应
- `WebView` 硬件加速
- Safe Area / `viewport-fit=cover`
- `Capacitor Haptics` 优先、浏览器 `vibrate()` 兜底

## `appbridge_slimshi.js` 暴露能力

构建完成后，复制包内页面会自动先加载：

```js
window.fidaAppBridgeSlimshi
```

常用能力：

- `getRuntimeInfo()`：识别当前是 `wechat` / `ios-browser` / `android-browser` / `pwa` / `capacitor` / `tauri` / `electron`
- `getApiBase()` / `setApiBase(url)`：读取或覆盖线上 API 根地址
- `patchNetwork()`：透明重写 `/api/*`
- `getInstallHint()` / `showInstallHint()` / `mountInstallHint(el)`：输出手机浏览器安装提示
- `requestFullscreen()`：请求全屏
- `vibrate('light' | 'medium' | 'heavy' | 'success' | 'warning')`

## 默认输出位置

默认都写到：

```bash
$HOME/Library/Caches/fida_native_slimshi
```

其中主要看：

- `desktop_artifacts_slimshi/`
- `mobile_artifacts_slimshi/`

如需自定义：

```bash
--cache /your/cache/path
--artifacts /your/output/path
```

## 交付建议

机主明早直接验收时，优先看这三条命令：

```bash
export FIDA_API_BASE_SLIMSHI="https://your-prod.vercel.app"
bash native_app_slimshi/desktop_tauri_slimshi/build_desktop_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```
