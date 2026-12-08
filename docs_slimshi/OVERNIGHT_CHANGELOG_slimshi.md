# 《Fida 钓场》彻夜工程 5 轮收官纪要（Overnight Engineering Changelog）

> **更新时间**：2026-12-08 清晨收官
> **目标**：把昨夜 5 轮 3A overhaul 收口到“可交接、可回归、可打包、可晨审”的最终态。
> **一句话结论**：核心 3A 重构、经济闭环、鱼拓/厨房/鱼塘/渔庄/社交/原生打包链已基本收齐；清晨追加了一轮启动防呆加固，重点补上首屏 fail-open 与 SW 线上缓存护栏。

## 一、晨起先看什么

1. `boot -> title -> map -> curtain -> first catch -> armory -> kitchen -> gyotaku -> pond/tank -> bistro -> travel` 这条新玩家主链是否顺滑。
2. 手机端 `mobile-compact` HUD 与教程气泡是否仍然不压抛投/提竿主操作区。
3. 原生打包命令能否一键起包，Web 包是否继续保持 `missing assets: 0`。

## 二、5 轮总览（按今晚推进顺序）

### Round 1：大框架定型与零“更多”HUD
- 3D 山海沙盘地图、语义分组 HUD、庭院鱼塘/设宴 UI 主干定型。
- 进图前幕布门禁、主循环去卡顿路线、偏振水面与 live boards / ponds 社交面完成接线。
- 代表提交：`866947d`、`0ff00b5`

### Round 2：线物理、渔具中心与鱼塘/巨缸双场景
- `C2` 无折角鱼线物理、沟渠/场景防穿模、海钓鱼叉与统一双标签 `#armory` 渔具中心落地。
- 私家鱼塘与室内生态巨缸完成同源留养数据与保护逻辑拆分。
- 代表提交：`024b141`、`dcb1b70`

### Round 3：3A 拟真手部、控鱼物理与近景修针
- 第一人称 3A 手部、鱼钩/竿线受力、切水声学、手机双拇指适配与沿岸感知重构完成。
- 竿线切线、抄网/搭钩/鱼叉、起鱼展台、Moire/glyph glitch 等细部问题被逐项修平。
- 代表提交：`96a3fcd`、`9e79458`

### Round 4：全量贴图挂载、社交云同步与总检收口
- Pack01..16 共 40+ 张 3D 法线/构件贴图全部挂载到 gear / props / spots / splash FX。
- 云同步、live refresh、Neon-safe social sync、Vercel analytics、最终整合提交完成。
- 代表提交：`c7e4ce4`、`e2312f7`、`8f55c6d`、`d6de002`

### Round 5：Fresh-Eyes 清晨防呆加固
- **Service Worker 护栏补齐**：显式跳过非 `GET`、`Range`、`chrome-extension://`、非 `http(s)` 与任意 `/api/` 路径；缓存写入统一收口到 `status === 200`，避免 `206 Partial Content` / opaque / 异常 `cache.put()` 角落问题。
- **首屏 fail-open 修正**：原有 `BOOT_HARD_MS` 仍被 `bootCanExit` 绑住，任一预热子阶段卡住都会导致 `#boot` 永不退场；现已改为真正的硬超时兜底。
- **标题页轻量化**：普通 fresh cold start 不再在标题页出现前同步 `game.load()` 默认钓场，也不再预取首钓场扫描件；只有 `?go` 直达水域才在标题前预热。普通玩家现在先见到 `#title`，真正【出发】时再 load 场景。
- 这轮修针的目标不是“再堆功能”，而是把清晨 fresh-eyes 暴露出来的启动与缓存风险提前堵住。

## 三、关键模块完成态

### 1. 启动、转场与防卡死
- 启动链保持 `index.html -> boot_stub_slimshi.js -> main_slimshi.js` 的轻入口设计。
- 进图幕布继续承担“先预热、后揭幕”的门禁职责，避免首次上鱼/过秤时临场编译。
- 清晨新增的两项启动防呆：
  - `BOOT_HARD_MS` 变成真正硬超时；
  - 标题前不再抢先构建默认钓场与扫描预热。

### 2. 手机 HUD、教程与触控心流
- `mobile-compact` HUD 已收束为“信息不丢、操作优先、右下主键不被压住”的布局。
- 教程目标识别继续兼容旧 `#touchbar` 与新 `#mob-right .mbtn.main` 主按钮目标。
- 顶部信息条、右侧动作组、鱼线/鱼口关键视野之间的冲突已比夜间早期版本大幅减少。

### 3. 渔具中心、经济节奏与成长反馈
- `#armory` 统一接管 rod / line / hooks / lures / baits / live bait / landing gear / shop / topup 入口。
- 真饵、活饵桶、滚轮/线杯/线色与当前挂饵状态均走即时刷新链路。
- 数值节奏继续维持“新手前段可快速完成第一件有效升级”的轻成长曲线，避免过早 grind。

### 4. 厨房、鱼拓、鱼塘/巨缸与深夜渔庄
- 三段式厨房、`📜` 水墨鱼拓、私家鱼塘、室内生态巨缸、深夜渔庄与设宴 Buff 形成完整闭环。
- 留养鱼数据在露天私家鱼塘与室内巨缸之间同源切换；受保护珍鱼不会误入渔庄借鲜流程。
- 鱼拓工坊仍是审美强化重点，明早可直接接着补宣纸、印章、边框与巨缸/庭院背景图。

### 5. 社交、云同步与原生壳
- 全服云存档、presence、好友鱼塘、NPC 邻居、榜单与留养同步链路已具备交付级形态。
- `appbridge_slimshi.js` 继续承担浏览器 / PWA / Tauri / Electron / Capacitor 的统一桥接与 `/api/*` 重写能力。
- Web / Desktop / Mobile 构建链均保留可落地脚本入口。

## 四、性能压测前后对比（晨读版）

| 项目 | 之前 | 现在 |
| --- | --- | --- |
| 首次进图体感 | 可能在首条大鱼、首个钓点、首个过秤展台上碰到临场编译卡顿 | 幕布门禁 + live-bake 预热，强调“先等半秒，不在实战卡” |
| 阴影刷新 | 高频无脑更新，GPU 深度 pass 冗余 | `shadowMap.autoUpdate` 改为按需刷新，文档记录约 `6x` 冗余 pass 收缩 |
| 标题页冷启动 | 默认钓场与扫描预热会抢在 `#title` 前启动，存在把 `#boot` 卡死的风险 | 标题先出、首钓场后 load；另加真正的 `BOOT_HARD_MS` fail-open |
| 弱机/软件渲染 | 高级水面/阴影/贴图在软件路径下成本过高 | SwiftShader / 软件渲染路径已做多档减负与保守建议 |
| 资源完整性 | 夜间高速迭代后最怕 404 / 漏图 / 漏字体 | 打包校验保持 `missing assets: 0` |
| 触控 HUD | 容易把信息和操作堆到一起 | `mobile-compact` 收折后以作钓主操作区优先 |

## 五、静态校验与回归记录

> 以下为彻夜收官阶段已拿到的关键结果，供明早快速复核：

- `python3 tools_slimshi/check_imports_slimshi.py`  
  `98 modules in js_slimshi, problems: 0`
- 全仓 `.js` 语法核查  
  `node --check ok: 126 files`
- `PYTHONPYCACHEPREFIX=/tmp/pycache_slimshi python3 -m py_compile api/index.py server_slimshi/*.py tools_slimshi/*.py`  
  通过
- `python3 tools_slimshi/balance_sim_slimshi.py`  
  `live-round3 parity: ok`
- `python3 server_slimshi/db_clean_slimshi.py --self-test`  
  `ok: true`
- `python3 tools_slimshi/social_test_slimshi.py`  
  `84/84 checks passed`
- `python3 tools_slimshi/pack_slimshi.py /tmp/fida_morning_pack_slimshi --no-zip`  
  `packed 1099 files, 148.4 MB`, `missing assets: 0`

## 六、明早原生打包速查

先设线上 API：

```bash
export FIDA_API_BASE_SLIMSHI="https://your-prod.vercel.app"
```

桌面端主方案（Tauri，自动带 Electron 兜底）：

```bash
bash native_app_slimshi/desktop_tauri_slimshi/build_desktop_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```

桌面端快速方案（直接拉 `.dmg / .exe / portable`）：

```bash
node native_app_slimshi/desktop_tauri_slimshi/build_electron_dmg_exe_slimshi.mjs --api-base "$FIDA_API_BASE_SLIMSHI"
```

移动端（同步 iOS / Android，默认产出 Android debug APK，并准备 iOS Xcode 工程）：

```bash
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```

只做 Android：

```bash
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI" --android-only
```

只做 iOS：

```bash
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI" --ios-only
```

## 七、晨审建议

- 先看启动体感：`#boot -> #title -> #map -> #curtain` 是否连贯。
- 再点四个地方做“第一眼验收”：
  - 手机 HUD 与教程气泡
  - `#armory` 首件升级节奏
  - 厨房三段交互 + 鱼拓
  - 鱼塘/巨缸切换 + 深夜渔庄
- 资产补图直接按 `MORNING_ASSET_WISHLIST_slimshi.md` 的 `Priority A` 开始，前 6 张最值当。
