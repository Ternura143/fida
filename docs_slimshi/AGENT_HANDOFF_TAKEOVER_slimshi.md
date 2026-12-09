# Fida 钓场 (`fishing-game/fida`) — 完整工程交接与 2026-12-10 清晨验收文档 (Agent Takeover Handoff)

> **交接更新时间**：2026-12-10 清晨收官 (UTC+8)
> **仓库根目录**：`/Users/slimshi/VSCode/Tencent/fishing-game/fida`
> **线上远端**：`origin` → `git@github.com:Slimshilin/fida.git`（主分支 `main`）
> **本地联机开发服务**：`http://127.0.0.1:8820/`（进程 `python3 tools_slimshi/serve_slimshi.py 8820 127.0.0.1 --social`，常驻勿杀）
> **Service Worker 缓存版本**：`fida-slimshi-v20`（自动清理 `v8`–`v19` 旧缓存）
> **一句话结论**：字体零混排、资产队列 `64/64` 清空、五模操控 + 顶栏磨砂 HUD + 经济闭环、内地免翻墙部署包、以及 SW `v13→v20` 的 3A 物理/光学/声学全部合入；清晨验收入口是四支柱 `prepush_master_qa_slimshi.py --full`。
>
> **SW `v20` 增量**：
> - 3D 远洋海鸟（pelagic seabirds）+ 五模 Coach 高亮环对齐顶栏磨砂 `#fishbar`（`#coachring` 跟打 live HUD）。
> - 下线 `fonts_slimshi/brush/` 草书包，打包体积 **`-3.6MB`**。

---

## ✅ 彻夜交付总览（SW `v13 → v19` 全量合入）

### 一、零混排字体 + 资产队列 100% 清空（`64/64` Mounted, `0` Pending Prompts）

1. **单文件预加载统一 CJK WOFF2**（`fonts_slimshi/unified_slimshi/`）：
   - `fida-cjk-400-normal_slimshi.woff2` 与 `fida-cjk-600-normal_slimshi.woff2` 在 `index.html` 首屏 `<link rel="preload">`；
   - **`6,029` glyphs**，`font_audit_slimshi.py` 报告 **`missing_game_cjk = 0`**；
   - 彻底消灭草书/衬线异步闪切、同屏混字重、以及 `鰤/鲯/鲹/鳡` 等词条掉字。后续缺字只走 `fonts_slimshi/font_audit_slimshi.py --build`，禁止手改 WOFF2。
2. **全部 16 包生图已提取、去背、挂载上线**：
   - `Pack 01–12`（48 张）+ `Pack R1–R4`（16 张）= **`64/64`** 已写入 `assets_slimshi/custom_slimshi/` 并由 `customtex_slimshi.js` 消费；
   - `docs_slimshi/ASSET_PROMPTS_MASTER_QUEUE_slimshi.md` 现为完成态总表，**`0` pending prompts**。机主醒来 **不必再刷任何生图包**。

### 二、五模操控、折叠屏适配、顶栏磨砂 HUD 与经济闭环

1. **全局五模实时操控切换器**（`js_slimshi/inputmode_slimshi.js`，HUD 入口 `🎮 操控`）：
   - `auto`：折叠屏外屏 `360×800` + 展开内屏方态 `768×884` / `884×1104` 自动路由；
   - `kbmouse`：键鼠同开；
   - `keyboard`：100% 无鼠标（含 `[H]` 折叠战术抽屉、全键盘抛投/搏鱼/菜单）；
   - `mouse`：100% 单手无键盘；
   - `touch`：触控优先（`mobile-compact` 右下主键不被信息条压住）。
2. **顶栏居中磨砂 HUD**（`#fishbar` + `#reelbox` 合一）：
   - `速比 / 泄力 / 钓深` 全部停靠在顶栏居中磨砂胶囊内；
   - 帧间位移 **`0px`**（无上下跳、无左右抖）；
   - 战术搏鱼抽屉 **默认展开**（照顾新玩家），`[H]` 一键折叠。
3. **右栏财富中枢**（`js_slimshi/wealthhub_slimshi.js`，入口 `💰 赚钱/充值`）：
   - 9 通路赚金币指南 + 一键跳转对应玩法；
   - 充值档 `¥6 / ¥30 / ¥128 / ¥648` 与补给中心同屏。
4. **鱼塘/巨缸端到端活鱼动作 + 联机防复活**：
   - 池内/缸内直接 `🍳 下厨` 与 `💰 卖掉`；
   - `/api/cook` 与 `/api/steal`  hardened 防复活同步；
   - `social_test_slimshi.py` **`213/213` passed**。

### 三、内地免翻墙公网部署包（`deploy_china_slimshi/`）

完整步骤见 `docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md`。三方案都 **100% 保留现有 Neon Postgres 云存档**（配 `DATABASE_URL` 即可；不配则回退本地 SQLite）：

| 方案 | 耗时 | 核心动作 | 内地体验 | 月成本 |
| --- | --- | --- | --- | --- |
| **Option A** | 5 分钟 | 自定义域名 DNS CNAME（`cname-china.vercel-dns.com`）+ `cloudflare_cache_worker_slimshi.js` 边缘缓存 `.woff2/.glb/.png/.jpg` | 约 100–200ms，免备案 | $0 |
| **Option B** | 15 分钟 | 腾讯云 Lighthouse 香港/内地节点，一键 `./deploy_lighthouse_slimshi.sh` → `serve_prod_slimshi.py` + `Caddyfile_slimshi`（自动 HTTPS / zstd） | HK **< 30–45ms**；已备案内地 **< 20ms** | 约 ¥24–34 |
| **Option C** | 10 分钟 | `Dockerfile_slimshi` 丢到 Zeabur / Sealos（选香港/东京集群） | 约 60–120ms | 约 $5 |

`*.vercel.app` 在内地会 DNS 污染 / SNI 阻断；公网上线请走 A/B/C，不要把默认 Vercel 域名当内地入口。

### 四、3A 物理定律、真 `.glb` 萌宠与解剖/光学拟真（SW `v13 → v19`）

代表提交：`1f621d4` (v13) → `8a798ef` (v14) → `31b0d27` (v15) → `2f76e0b` (v16) → `701a049` (v17) → `2635975` (v18) → **本晨 `v19` 收官**。

1. **岸边真 `.glb` 3D 萌宠**（`minY = 0` 贴地，禁止浮空/陷地）：
   - 六只手雕 chibi：`shiba` / `corgi` / `samoyed` / `calico` / `orangecat` / `siamese`；
   - 岸边/栈桥贴身跟随钓手，搏鱼时加油助威。
2. **鱼类解剖与光学**：
   - 真颌骨 / 上颌褶皱 / 鳃泵（口盖–鳃盖相位 **`105°`**）/ 八字胸鳍悬停划水；
   - 凹陷虹膜 + 凸角膜穹顶 + 狗鱼 tapetum 夜视反光；
   - 博物馆级 3D `shrimp` / `crab` / `squid` / `scallop`；
   - 岸边 `Heron` / `Dragonfly` / `Frog` 与奇物标本；
   - 图鉴 `1.0` 全细节 3D 转盘 + `#armory` 惯性 3D 转盘。
3. **水动力 / 机构 / 声学**：
   - 合并 Kelvin 船波、阿基米德浮力起伏、水下悬链线；
   - 冰钓 3D 雪面 Flasher 声呐箱、海钓 CHIRP 右缘实时 A-Scope 回波条；
   - 视觉作钓悬停检视 + 甩尾拒食漩涡；
   - 旅行 U 环飞蝇抛投 + Poiseuille 河剪切 mend 波 + `EI(s)` 竿锥度弯曲；
   - 梅尔森绷线啸叫（`f ∝ √T`）、Minnaert 水花空腔（`f ∝ 1/R`）；
   - 复古秤盘重力水珠滴落；
   - `#aquarium` 24 槽 Stokes 锦鲤颗粒投喂 + Strouhal 螺旋气泡。

---

## 🔒 五、强制四支柱 Pre-Push QA 门禁（每次迭代后 / 每次 `git push` 前 100% 必过）

**禁止**只跑 `node --check` 或 `?manual` 步进就宣称修好。临时文件只放 `fida/tmp_work_slimshi/`，**永不写 `/tmp/`**。

Skill：`.cursor/skills/fida-prepush-qa-slimshi/SKILL.md`

```bash
cd /Users/slimshi/VSCode/Tencent/fishing-game/fida
export PYTHONPYCACHEPREFIX="/Users/slimshi/VSCode/Tencent/fishing-game/fida/tmp_work_slimshi/qa_skill_work_slimshi/pycache_slimshi"

# 迭代中
python3 -u tools_slimshi/prepush_master_qa_slimshi.py --url http://127.0.0.1:8820/ --quick

# push 前（四支柱全开）
python3 -u tools_slimshi/prepush_master_qa_slimshi.py --url http://127.0.0.1:8820/ --full
```

| 支柱 | 覆盖 | 通过标准 |
| --- | --- | --- |
| **A stutter** | 41 鱼种 × 全部钓具 × 全部界面切换 | 热身后无 `≥50ms` 尖峰、`NewProg = 0`、`PoolMiss = 0` |
| **B clipping** | 宠物贴地、起鱼、reveal 唇夹、鱼缸/鱼塘、厨盘 | 宠物 `bbox.min.y ≈ 0`；落地鱼不穿地形；唇夹非 NaN；缸/塘不穿壁 |
| **C responsive** | **14 视口 × 5 操控模式**（11 常规 + 折叠外屏 `360×800` + 内屏 `768×884` / `884×1104`；`auto/kbmouse/keyboard/mouse/touch`） | 零遮挡 / 零消失 / 零畸形按键 |
| **D gates** | 见下表 | 全部绿才允许 push |

**支柱 D 子门禁（`--full`）：**

1. `adversarial_boot_guard_slimshi.py` → **`8/8 PASSED`**，冷启动 **`#title` < 0.5s**（硬上限 < 1.8s，fail-open）
2. `all_methods_smoke_guard_slimshi.py` → **`16/16`**
3. `big_fish_profiler_slimshi.py --strict` → **`7/7`**（`PoolMiss = 0`，`NewProg = 0`，`>33ms = 0`）
4. `social_test_slimshi.py` → **`213/213`**
5. `fonts_slimshi/font_audit_slimshi.py` → **`0 missing`**（`missing_game_cjk = 0`）
6. `pack_slimshi.py ./tmp_work_slimshi/pack_check --no-zip` → **`missing assets: 0`**（随后 `shutil.rmtree` 清掉工作区临时目录）
7. **50 次界面切换零 GPU 泄漏审计**（`renderer.info` 程序/几何不单调泄漏）
8. `check_imports_slimshi.py` → `problems: 0`

任一支柱未 100% 通过前 **禁止 `git push`**。线上在玩用户零掉线，Neon 存档与鱼塘数据必须 100% 向后兼容。

---

## 🏛 六、仍有效的历史架构备忘（浓缩，勿回退）

这些是 12-08 / 12-09 已合入、本晨仍然成立的骨架，接手时不要拆：

1. **启动链**：`index.html → boot_stub_slimshi.js → main_slimshi.js`。`BOOT_HARD_MS` 是真正硬超时 fail-open；普通冷启动先出 `#title`，默认钓场与扫描件只在【出发】或 `?go` 时才 load。SW 跳过非 `GET`、`Range`、`chrome-extension://`、非 `http(s)` 与任意 `/api/`，只缓存 `status === 200`。
2. **进图幕布 + live-bake**：先预热后揭幕，避免首条大鱼 / 过秤临场编译（`NewProg = 0`）。
3. **Wave-4 社交与收藏殿堂**：零延迟偷鱼抄网（`0` 帧双抄网重影）；室内皇家巨幕馆 `4.15m × 1.32m` + 室外苏式鱼塘 `6.3m × 4.3m`（同屏 28 尾）；Hover-to-Wheel 智能滚轮路由。
4. **Wave-5/6 水文与摄影棚**：水面着色器内雨滴涟漪（`0` 额外 DrawCall）；`#cond` 五档天时；镇馆鱼王金环 + 院主铭牌 + 3D 纪念摄影棚。
5. **原生壳**：`appbridge_slimshi.js` 统一浏览器 / PWA / Tauri / Electron / Capacitor；Web / Desktop / Mobile 构建脚本仍可用（见 changelog 第六节）。
6. **性能护栏**：`shadowMap.autoUpdate` 按需刷新；SwiftShader / 软件渲染多档减负；海鲜预池化 `PoolMiss = 0`。

---

## 🌅 七、机主醒来验收清单（按顺序，约 8 分钟）

1. 硬刷新一次（让 SW `v19` 接管），确认 `#boot → #title` 无卡停、无混字体闪切。
2. `🎮 操控` 把五种模式各点一遍；折叠外屏 / 内屏方态各看一眼顶栏磨砂胶囊是否仍居中、`0px` 抖动。
3. 右栏 `💰 赚钱/充值` 打开财富中枢，点一通路跳转 + 看清 `¥6/¥30/¥128/¥648`。
4. 鱼塘/巨缸里对一条活鱼点 `🍳 下厨` 与 `💰 卖掉`，确认不会复活回塘。
5. 岸边六只 `.glb` 萌宠贴地（`minY = 0`），搏鱼时会动；图鉴 3D 转盘与 `#armory` 惯性转盘可拖。
6. 资产：打开 `ASSET_PROMPTS_MASTER_QUEUE_slimshi.md` 应看到 **`64/64` 已挂载、`0` pending**——无需再刷包。
7. 若要给内地玩家发链接：按 `CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md` 走 Option A（最快）或 Option B（最丝滑），不要发 `*.vercel.app`。

---

## 📦 八、原生打包速查（需要发桌面/手机包时）

```bash
export FIDA_API_BASE_SLIMSHI="https://your-prod.vercel.app"   # 或 Option A/B/C 的公网域名

# 桌面（Tauri，Electron 兜底）
bash native_app_slimshi/desktop_tauri_slimshi/build_desktop_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"

# 移动（默认同出 Android debug APK + iOS Xcode 工程）
bash native_app_slimshi/mobile_capacitor_slimshi/build_mobile_slimshi.sh --api-base "$FIDA_API_BASE_SLIMSHI"
```

内地包请把 `FIDA_API_BASE_SLIMSHI` 指到 Option A/B/C 的域名，而不是被污染的 `*.vercel.app`。
