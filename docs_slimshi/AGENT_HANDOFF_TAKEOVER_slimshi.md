# Fida 钓场 (`fishing-game/fida`) — 完整工程交接文档 (Agent Takeover Handoff)

> **交接时间**：2026-12-08 12:25 (UTC+8)
> **仓库根目录**：`/Users/slimshi/VSCode/Tencent/fishing-game/fida`
> **线上远端**：`origin` → `git@github.com:Slimshilin/fida.git`（主分支 `main`，备份分支 `nightly-3a-overhaul`）
> **当前线上 & 本地 `HEAD`**：`3948cad`（回退稳定基线参考：`8f55c6d` / `e2312f7`）
> **本地联机开发服务**：`http://127.0.0.1:8820/`（进程 `python3 tools_slimshi/serve_slimshi.py 8820 127.0.0.1 --social`）

---

## 🚨 P0 第一紧急任务（接手后第 1 步必做：修复 `3948cad` 初始页面卡死进不去的问题！）

**现状症状**：机主反馈线上 `3948cad` 版本现在连**初始标题页面都加载不进去**（卡在加载页，甚至主线程微任务死锁无响应）。
**已 100% 精确定位的 4 个直接致命根因（其中根因 #0 是造成主线程微任务死循环卡死的元凶！接手 Agent 直接修这 4 处即可在 2 分钟内彻底恢复秒进）**：

0. **【头号元凶 · 微任务无限死循环锁死主线程！】`js_slimshi/fishloader_slimshi.js` 第 `578–582`、`608–611` 与 `685–691` 行 `MutationObserver` 自激死循环**
   - `installBodyObserver()` 在 `document.body` 上注册了 `{ childList: true, subtree: true }` 的 `MutationObserver`。
   - 每当页面内有任何 `innerHTML` / `textContent` 变动（例如 `bootPct.textContent` 或 `markBootPhase` 的 `boot.innerHTML = ...`），回调调用 `ensureBootEnhancement()` → 第 `580` 行无条件再次调用 `bindSourceProgress()` → 第 `566` 行调用 `sync()` → `controller.setProgress()` 修改鱼跃进度条内部的 `textContent`（在 JavaScript 中修改 `el.textContent` 会替换文本子节点，**直接触发 `document.body` 的 `childList` 变动！**）→ 再次同步触发微任务 `MutationObserver` 回调！
   - 这直接形成了 **永不退出的微任务无限递归死循环（Microtask Starvation Deadlock）**，把主线程 `100%` 焊死，`requestAnimationFrame` 连第 1 帧都进不去！
   - **一招根治**：在 `fishloader_slimshi.js` 中：① 当 `hook && hook.__fishloaderController` 已绑定同一个 `fillExisting`（`controller.__sourceFill === fillExisting`）时，直接 `return` **绝不重复调 `bindSourceProgress` / `sync()`**；② 将 `installBodyObserver` 回调做 `requestAnimationFrame` 节流去重，且 `setProgress` 在文本未变时不写 `textContent`！

1. **致命根因 A —— `js_slimshi/main_slimshi.js` 第 0 帧 `game.spot === null` 空指针崩溃（杀死整个 `requestAnimationFrame` 主循环！）**
   - 在 `3948cad` 中，`main_slimshi.js` 把原本同步执行的 `game.load(initialSpot, initialMode)` 改成了宏任务 `setTimeout(bootInitialSpot, 0)`（第 `152–162` 行），但却在第 `354` 行立即启动了 `requestAnimationFrame(frame)`！
   - 当浏览器首帧 `rAF` 早于 `setTimeout(..., 0)` 触发（或未带 `?go` 参数未调 `bootInitialSpot` 时），`game.spot` 为 `null`！`frame()` 调用 `game.update(dt)`（`js_slimshi/game_slimshi.js`）时直接访问 `spot.boat` / `spot.update` 抛出 `Uncaught TypeError: Cannot read properties of null`，导致 `frame()` 在第 `352` 行再次注册 `requestAnimationFrame(frame)` 之前直接崩溃退出，**主循环第 0 帧当场死亡**！
   - **修复方案**：
     - 要么恢复 `bootInitialSpot()` 在启动 `requestAnimationFrame(frame)` 之前同步调用（或在 `game.update` / `game.render` 顶部加 `if (!game.spot) return;` 空安全守卫！两者建议同时加上！）。

2. **致命根因 B —— `js_slimshi/boot_stub_slimshi.js` 注入的全屏遮罩 `[data-boot-stub-slimshi]` 永远没有被移除！**
   - `index.html` 入口改成了 `./js_slimshi/boot_stub_slimshi.js`。它在 `#ui` 下挂载了全屏遮罩 `<div data-boot-stub-slimshi>`（`position: fixed; inset: 0; z-index: 5; background: radial-gradient(...)`）。
   - 全仓库没有任何代码在 `ui.hideBoot()` 或 `ui.title()` 时执行 `document.querySelectorAll('[data-boot-stub-slimshi]').forEach(el => el.remove())`！即使底层加载完成，这层全屏深色遮罩也会一直盖在标题页 `#title` 上！
   - **修复方案**：在 `#boot` 挂载完成（`createUI`）或 `ui.hideBoot()` / `ui.title()` 执行时，立即移除 `[data-boot-stub-slimshi]`（或者直接去掉 `boot_stub_slimshi.js` 恢复 `index.html` 直引 `./js_slimshi/main_slimshi.js`，用原有的 `#boot` 加载页即可，更简单稳健！）。

3. **致命根因 C —— `js_slimshi/main_slimshi.js` 第 `325` 行 `bootCanExit` 死锁无超时兜底！**
   - `3948cad` 第 `325` 行误写成了：
     `if ((bootCanExit && bootElapsed >= BOOT_MIN_MS && bootSmoothStreak >= 3) || (bootCanExit && bootElapsed >= BOOT_HARD_MS) || manual)`
   - 注意看 `||` 右边也带了 `bootCanExit &&`！一旦任何一张可选贴图失败、或 `warmup` 因未进地图处于 `stage === 'idle'`（`ready === false`）、或 `ui.thumbWarmState` 未就绪，`bootCanExit` 永远为 `false`，硬超时完全失效，进度条永久卡死在 99%！
   - **修复方案**：
     - 首屏目标是**极速进入 `#title` 标题页（`< 1.0s`）**！不要在打开网页看标题页之前做长达十几秒的全量预烘焙；等玩家在标题页或地图页点「开始垂钓 / 出发」进入具体目标钓场（`#curtain`）时，再针对所选钓场按需加载与预热，并确保硬超时兜底是不带 `bootCanExit &&` 的真正无条件放行守卫！

> ⚠️ **注意当前工作树未提交状态**：
> 运行 `git status` 可见 4 个文件有少量未提交修改（`js_slimshi/main_slimshi.js`、`release_slimshi/web_slimshi/sw_slimshi.js`、`docs_slimshi/MORNING_ASSET_WISHLIST_slimshi.md`、`docs_slimshi/OVERNIGHT_CHANGELOG_slimshi.md`），是上一轮被中断的巡检子代理留下的半成品。请先用 `git diff` 审阅后再整合修复。

---

## 🔒 一、机主铁律与工程红线（NON-NEGOTIABLE，接手必读！）

1. **沟通语言**：全程使用中文向机主汇报，坦诚直接、不粉饰未实测通过的结果。
2. **文件命名铁律**：
   - 所有新增的代码、贴图、工具脚本、文档、目录 **必须以 `_slimshi` 结尾**（例如 `foo_slimshi.js`、`bar_slimshi.png`）。
   - 仅标准根配置文件豁免：`README.md`, `index.html`, `vercel.json`, `api/index.py`, `.gitignore`, `.vercelignore`。
   - **绝对禁止删除** `/Users/slimshi/VSCode/Tencent/fishing-game/slim-web-design_20261203-1208_slimshi.zip`（其解压后的设计规范在 `/tmp/slim_web_design_skill/slim-web-design/`）。
3. **进程管理与防发热铁律（极其重要！）**：
   - **严禁执行 `pkill` 或 `killall`**！只能通过精确 `PID`（`kill <pid>`）关闭你自己拉起的测试子进程。
   - **显存与风扇卫生**：严禁同时打开多个 WebGL 浏览器标签页，也严禁把 `cursor-ide-browser` 标签页或无头测试 Chrome 留在后台不关（昨晚因截图超时漏关了一个内置 WebGL 标签页导致机主电脑白白发热一晚！每次用浏览器验证完必须立即 `unlock` + `close`，并用 `ps` 确认后台 `0` 残留测试 Chrome！）。
4. **线上部署与玩家数据绝对安全**：
   - 线上部署在 Vercel（绑定了 **Neon PostgreSQL** 永久云数据库 + **Vercel Web Analytics**）。
   - **每次 `git push origin main` 绝不能影响正在游玩的线上用户和他们的存档/鱼塘/排行榜数据**：数据库 Schema 变更只能做 100% 向后兼容的幂等增量演进（`ADD COLUMN IF NOT EXISTS`），严禁破坏性删表或覆盖回退玩家存档。
   - 注意 `sw_slimshi.js`（Service Worker）：若保留 Service Worker，务必确认它不会缓存坏版本的 HTML/JS 导致热更新失灵（建议在首屏彻底修稳前，对 `sw_slimshi.js` 保持极度克制或加上一键自注销版本号升级机制）。
5. **审美与 UI 品味规范（`slim-web-design` × 宋韵水墨）**：
   - 必读 `/tmp/slim_web_design_skill/slim-web-design/SKILL.md`：通透马卡龙水色背景（`--sky-soft`, `--mint-soft`, `--apricot-soft`, `--iris-soft`）、Q 弹弹簧曲线 `cubic-bezier(.34, 1.56, .64, 1)`（只动画 `transform` 和 `opacity`）、无脏灰边框、自然口语文案。
   - **高对比度可读性**：宣纸/毛玻璃底配浓墨深字（正文对比度 `≥ 7:1`，次级标签 `≥ 4.8:1`），严禁浅底配浅金/米白字，严禁固定高度 `overflow: hidden` 导致文字重叠或【出发】等底部按钮被裁切消失（所有界面在不同宽高比下装不下时必须出顺滑滚轮！）。
6. **无独立 GPU 电脑与手机端流畅度底线**：
   - 必须保证没有独立显卡的核显办公本、旧款轻薄本以及手机端都能流畅运行不卡死、不闪退。
7. **提交前硬门禁与 5 段式 Commit**：
   - 必跑校验（**注意：临时目录一律放在工作区内 `fida/tmp_work_slimshi/`，已被 `.gitignore` 中 `tmp_*_slimshi/` 忽略，严禁写 `/tmp/...` 或 `rm -rf /tmp/...` 以免触发沙盒外权限弹窗阻塞！**）：
     - `python3 tools_slimshi/check_imports_slimshi.py`（`problems: 0`）
     - `node --check` 检查修改的 JS 文件
     - `PYTHONPYCACHEPREFIX=./tmp_work_slimshi/pycache python3 -m py_compile api/index.py server_slimshi/*.py`
     - `python3 tools_slimshi/pack_slimshi.py ./tmp_work_slimshi/pack_test --no-zip && python3 -c "import shutil; shutil.rmtree('./tmp_work_slimshi', ignore_errors=True)"`（`missing assets: 0`）
   - 此外已在 `/Users/slimshi/VSCode/Tencent/fishing-game/.cursor/rules/agent_permissions_and_hygiene_slimshi.mdc` 写入全局常驻规则（`alwaysApply: true`），后续接手的所有 Agent 都会自动加载遵守。
   - Commit Message 包含五段：`[用户需求 / Owner Requirements]`、`[已实现内容 / Implemented Features]`、`[实现方法 / Technical Approach]`、`[待实现步骤 / Pending Next Steps]`、`[潜在风险与防控 / Risks & Mitigations]`。

---

## 🗺️ 二、近期 Commit 演进栈与各模块位置速查

| Commit | 时间 | 说明与状态 |
| :--- | :--- | :--- |
| `3948cad` | `12-08 04:50` | **当前 `HEAD`**。引入了 `boot_stub_slimshi.js` 与延迟 `bootInitialSpot`（**导致了上述 P0 首屏卡死 Bug**），同时包含软件渲染减负、厨房音效、`84/84` 联机测试修复。 |
| `d6de002` | `12-08 02:55` | 彻夜功能大总装：离线贴图瘦身 `-45.1%`、按钓场加载扫描件、`quality_advisor_slimshi.js`、`fishloader_slimshi.js`（三鱼跃水进度条）、`#curtain` 一景一画入境页、`#armory` 23 张精拍图+微距 3D+滚轮、`#map`【出发】固定底部、手机收折 HUD、室内巨缸 `SCENE A` 修复、去锦标赛、`gyotaku_slimshi.js`（水墨鱼拓）、厨房三段式交互、`balance_sim_slimshi.py` 数值调优、`native_app_slimshi/` 打包脚手架。 |
| `8f55c6d` | `12-08 01:45` | **最后一个不含 `boot_stub` / `sw_slimshi` 的稳定线上基线**：含 Neon Postgres 小写列名修复、历史进度回填公开榜、`db_clean_slimshi.py` 脏数据自动清洗、鱼塘被偷强警报横幅、2.35m 深水鱼塘与浮漂水面不透底、3D 虚空占位网格清理、沿岸漫步 `walkshore_slimshi.js`、气压与正口/浅唇物理、深夜渔庄 `izakaya_slimshi.js`。 |
| `e2312f7` | `12-07 23:18` | 全量 377 张 3D 贴图/法线入库、手机可拖拽 HUD、Vercel Web Analytics。 |

### 核心代码地图
- **启动与渲染核心**：`index.html`, `js_slimshi/boot_stub_slimshi.js`, `js_slimshi/main_slimshi.js`, `js_slimshi/core_slimshi.js`, `js_slimshi/warmup_slimshi.js`, `js_slimshi/optimize_slimshi.js`, `js_slimshi/customtex_slimshi.js`, `js_slimshi/scan_slimshi.js`, `js_slimshi/quality_advisor_slimshi.js`, `js_slimshi/fishloader_slimshi.js`
- **主循环与六大垂钓模式**：`js_slimshi/game_slimshi.js`, `js_slimshi/modes_slimshi.js`（台钓/路亚/偷鱼）, `js_slimshi/modes2_slimshi.js`（飞蝇/冰钓）, `js_slimshi/sea_slimshi.js`（远海铁板/波爬/活饵）, `js_slimshi/walkshore_slimshi.js`（沿岸漫步+海鸟饵球）, `js_slimshi/sightfish_slimshi.js`（浅滩目视真鱼）, `js_slimshi/conditions_slimshi.js`（气压鱼情）
- **水体、钓场与 3D 鱼/手/装备**：`js_slimshi/water_slimshi.js`, `js_slimshi/spots_slimshi.js`, `js_slimshi/spots2_slimshi.js`, `js_slimshi/spots3_slimshi.js`, `js_slimshi/spots4_slimshi.js`, `js_slimshi/fish_slimshi.js`, `js_slimshi/seafood_slimshi.js`, `js_slimshi/arms_slimshi.js`, `js_slimshi/rod_slimshi.js`, `js_slimshi/reels_slimshi.js`, `js_slimshi/net_slimshi.js`, `js_slimshi/gaff_slimshi.js`, `js_slimshi/reveal_slimshi.js`
- **UI、装备库、手机端与副玩法**：`js_slimshi/ui_slimshi.js`, `js_slimshi/armory_slimshi.js`, `js_slimshi/gearpreview3d_slimshi.js`, `js_slimshi/mobile_slimshi.js`, `js_slimshi/layout_slimshi.js`, `js_slimshi/aquarium_slimshi.js`（`pond` 露天鱼塘 + `tank` 室内生态巨缸）, `js_slimshi/cook_slimshi.js` + `js_slimshi/dishes_slimshi.js`（厨房料理）, `js_slimshi/gyotaku_slimshi.js`（水墨鱼拓）, `js_slimshi/izakaya_slimshi.js`（深夜渔庄）, `js_slimshi/devtour_slimshi.js`（`F4` 16 站导览）
- **云端联机与社交后端**：`api/index.py`, `server_slimshi/http_slimshi.py`, `server_slimshi/api_slimshi.py`, `server_slimshi/cloud_store_slimshi.py`, `server_slimshi/db_clean_slimshi.py`, `js_slimshi/social_slimshi.js`

---

## 🎯 三、给接手 Agent 的清晰行动路线（建议严格按此顺序执行）

### 第 1 步（当务之急 · 5 分钟内恢复实机可进可玩并真浏览器亲眼验通！）
1. 修复上述 **P0 的 3 处首屏启动死锁/崩溃**（`main_slimshi.js` 的 `game.spot` 初始化与 `bootCanExit` 超时放行、移除 `boot_stub_slimshi.js` 残留遮罩、检查 `sw_slimshi.js` 是否缓存了旧脚本并在必要时递增 `CACHE_VERSION` 自刷缓存）。
2. **必须用真实浏览器打开 `http://127.0.0.1:8820/` 亲眼验证**（只开 1 个标签页，验完立刻关掉！）：
   - 确认无缓存首次打开 **3 秒内顺畅进入 `#title` 标题页**，控制台 **0 报错**；
   - 点击「开始垂钓」通过 `#curtain`（确认一景一画与三鱼跃水进度条正常显示并顺利消失）进入钓场！

### 第 2 步（逐项真机实测机主最关心的体验点，切勿只跑静态 `node --check`！）
之前犯的最大教训是**过度依赖静态语法检查而缺少真机端到端肉眼核验**。请在真实浏览器中逐一实测确认：
1. **中鱼与起大鱼零卡顿**：实测台钓、路亚、远海从抛竿 → 咬钩 `hook` → 遛鱼 → 抄网/搭钩/鱼叉起鱼 → `reveal` 称重展台 → 结算单 `#card`，确认全程无卡死、无单帧长阻塞；
2. **加载速度与画质分档体验**：实测标题页的「⚡极速高帧 / ⚖️均衡丝滑 / 💎典藏臻享」智能推荐切换是否真正生效，弱机/无独显模式下帧率是否稳定丝滑；
3. **跨分辨率与手机视角 UI 检查**：
   - 检查 `#armory` 渔具界面（确认精拍图与 3D 展台美观无 Toy 感、文字零重叠、滚轮顺畅）；
   - 检查 `#map` 地图选点页在矮窗口（如 `1280×600`）与手机竖屏/横屏下 **【出发】按钮 100% 可见**；
   - 检查手机触控视角下顶栏收折胶囊（`🌤️ 钓况 ▾`、`🪙 金币 ▾`、`☷ 功能坞`）展开/收起是否自然无遮挡；
4. **室内生态巨缸、深水观漂、别人家鱼塘图卡、偷鱼提醒与厨房三段式做菜**：逐一打开实机看一眼画面，确保无穿模、无破图、无虚空占位几何体。

### 第 3 步（待机主确认后可推进的可选美术增补）
- 已整理好生图提示词清单：`docs_slimshi/MORNING_ASSET_WISHLIST_slimshi.md`（含 16 张水墨/场景/名菜图 + 12 张细分渔具单品精拍图 Prompt），等核心流畅度与首屏修复让机主满意后，可配合机主生图挂载。
