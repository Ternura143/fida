# 《Fida 钓场》彻夜工程收官纪要（Overnight Engineering Changelog）

> **更新时间**：2026-12-10 清晨收官
> **Service Worker**：`fida-slimshi-v20`（本夜 `v13 → v20`）
> **目标**：把 12-09 入夜到 12-10 清晨的字体/资产清零、操控与经济闭环、内地部署包、以及 3A 物理/光学/声学定律，收口到“可交接、可回归、可打包、可晨审”的最终态。
> **一句话结论**：统一 CJK WOFF2（`6,029` glyphs，`missing_game_cjk = 0`）+ 资产队列 **`64/64` 挂载、`0` pending**；五模操控 / 折叠屏 / 顶栏磨砂 HUD / 财富中枢 / 塘缸下厨卖掉已闭环；内地免翻墙三方案可发；3A 真 `.glb` 萌宠与水动力/声学定律合入 SW `v20`；清晨强制门禁升级为四支柱 `prepush_master_qa_slimshi.py --full`。

---

## 一、晨起先看什么

1. 硬刷新后 SW `v20` 接管：`#boot → #title` 无混字体闪切、无卡停在某一百分比。
2. `🎮 操控` 五模 + 折叠外屏 `360×800` / 内屏 `768×884`·`884×1104`：顶栏 `#fishbar` + `#reelbox` 磨砂胶囊居中、`0px` 抖动。
3. 右栏 `💰 赚钱/充值` 九通路 + `¥6/¥30/¥128/¥648`；鱼塘/巨缸 `🍳 下厨` / `💰 卖掉` 不会把鱼复活回塘。
4. `docs_slimshi/ASSET_PROMPTS_MASTER_QUEUE_slimshi.md` 已是完成态：**16 包、64/64 图、0 pending**。不必再刷生图。
5. 原生 / 内地包：Web `missing assets: 0`；公网入口走 `CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md` 的 Option A/B/C，不要发 `*.vercel.app`。

---

## 二、本夜总览（SW `v13 → v20`，按合入顺序）

### Round v13 — 操控、HUD、经济、部署骨架（`1f621d4`）
- 五模实时操控切换器（`inputmode_slimshi.js`）：`auto` / `kbmouse` / `keyboard`（100% 无鼠标）/ `mouse`（100% 单手无键盘）/ `touch`。
- `auto` 折叠屏：外屏 `360×800`，展开内屏方态 `768×884` / `884×1104`。
- 顶栏居中磨砂合一 HUD：`#fishbar` + `#reelbox`，`速比 / 泄力 / 钓深` 停靠胶囊内；战术抽屉默认展开、`[H]` 可折。
- 右栏财富中枢 `wealthhub_slimshi.js`：9 通路赚金币一键跳转 + 充值/补给。
- 塘/缸活鱼 `🍳 下厨` & `💰 卖掉`；`/api/cook` `/api/steal` 防复活。
- 岸边手雕 `.glb` 萌宠起步 + 真鱼颌骨；`deploy_china_slimshi/` 三方案骨架落地。

### Round v14 — 水动力、冰钓声呐、贴地萌宠、零泄漏（`8a798ef`）
- 合并 Kelvin 船波、阿基米德浮力起伏、水下悬链线。
- 3D 雪面 Ice Flasher 声呐箱。
- 六品种 `.glb` 岸边伴侣贴地（`minY = 0`）：`shiba` / `corgi` / `samoyed` / `calico` / `orangecat` / `siamese`。
- 按竿级上岸兵器；**50 次界面切换零 GPU 泄漏、60fps 耐力**。

### Round v15 — 海鲜解剖、拟饵水动、岸营与风场（`31b0d27`）
- 博物馆级 3D `shrimp` / `crab` / `squid` / `scallop`。
- 拟饵水动力 + 岸/船 3D 营地道具 + 统一 3D 风场。

### Round v16 — 岸边野生动物、鳃泵、过秤（`2f76e0b`）
- 3D `Heron` / `Dragonfly` / `Frog` 与奇物标本。
- 口盖–鳃盖两相鳃泵 **`105°`** + 八字胸鳍悬停划水。
- 锦标过秤鼓轮滚字。

### Round v17 — 声学、飞蝇行波、沙盘与拆卸（`701a049`）
- 梅尔森绷线啸叫 `f ∝ √T`；Minnaert 水花空腔 `f ∝ 1/R`。
- 旅行 U 环飞蝇抛投 + Poiseuille 河剪切 mend 波。
- 3D 山海沙盘流向；场景拆卸无泄漏。

### Round v18 — 角膜光学、秤盘水珠、缸内颗粒/气泡（`2635975`）
- 凹陷虹膜 + 凸角膜穹顶 + 狗鱼 tapetum。
- 复古秤盘重力水珠。
- `#aquarium` 24 槽 Stokes 锦鲤颗粒 + Strouhal 螺旋气泡。

### Round v19 — 清晨收官（本晨）
- Service Worker 升至 **`fida-slimshi-v19`**，强制清掉 `v8`–`v18` 旧缓存。
- 单文件预加载统一 CJK WOFF2（`fida-cjk-400-normal_slimshi.woff2` & `600`，**`6,029` glyphs，`missing_game_cjk = 0`**），零混排、零草书/衬线闪切。
- 资产队列封板：`Pack 01–12` + `Pack R1–R4` = **`64/64` 已挂载**，主队列 **`0` pending prompts**。
- 图鉴 `1.0` 全细节 3D 标本转盘 + `#armory` 惯性 3D 转盘收口。
- 海钓 CHIRP 右缘实时 A-Scope、视觉作钓悬停检视 / 甩尾拒食漩涡、`EI(s)` 竿锥度弯曲写入同一物理层。
- 四支柱 Pre-Push QA 升为强制门禁（见第五节）。

### Round v20 — Milestone 22 门禁收口（本晨）
- 3D 远洋海鸟（pelagic seabirds）+ 五模 Coach 高亮环对齐顶栏磨砂 `#fishbar`（`#coachring` 跟打 live HUD，纯键盘 `J` / `K` / `A D` / `Q E`）。
- 下线 `fonts_slimshi/brush/` 草书包，打包体积 **`-3.6MB`**；Service Worker 升至 **`fida-slimshi-v20`**，强制清掉 `v8`–`v19` 旧缓存。

---

## 三、关键模块完成态（2026-12-10）

### 1. 字体与资产
- 预加载统一 WOFF2 取代分片 `Ma Shan Zheng` 混排方案；全游戏汉字（含鱼种/奇物/钓场）同一字族、400/600 两档。
- `ASSET_PROMPTS_MASTER_QUEUE_slimshi.md` 从“12 个待刷 Pack / 48 张”变为 **完成态总表**：48 + 16 = 64 张全部 QA 通过并挂载（含 Pack 04 去背、Pack 11 四宫格裁切修复）。机主 **无待办生图**。

### 2. 启动、转场与防卡死
- 启动链保持 `index.html → boot_stub_slimshi.js → main_slimshi.js`。
- `BOOT_HARD_MS` 真正硬超时；标题页不再抢先 `game.load()` 默认钓场。
- SW 跳过非 GET / Range / extension / 非 http(s) / `/api/*`；只 `cache.put()` `200`。
- 对抗式启动护栏目标：`8/8`、`#title < 0.5s`。

### 3. 操控、折叠屏与 HUD
- 五模切换器是唯一输入源；`auto` 负责折叠外/内屏几何。
- 顶栏磨砂胶囊是唯一顶栏物理位置（不再左右分家），帧间 `0px` 位移。
- `mobile-compact` 仍以右下主键为最高优先级；教程气泡不得压抛投/提竿。

### 4. 经济、厨房、鱼塘/巨缸与社交
- `#armory` 统一渔具；财富中枢接管“怎么赚钱 / 怎么充值”，避免玩家在商店里迷路。
- 三段式厨房 + 水墨鱼拓 + 私塘/巨缸同源留养仍在；本夜补上池内直接下厨/卖掉，以及 cook/steal 防复活。
- 社交测试从历史 `84/84` → `125/125` 再升到本晨 **`213/213`**。

### 5. 3A 表现层
- 萌宠从 SDF 布偶升级为真 `.glb` 手雕，贴地伴随。
- 鱼、海鲜、岸边生物、图鉴/军械库转盘全部走解剖级 3D。
- 水、线、竿、声、气泡、秤盘水珠全部有对应物理定律（Kelvin / Archimedes / Poiseuille / Mersenne / Minnaert / Stokes / Strouhal）。

### 6. 内地部署
- `deploy_china_slimshi/` 现成可跑：
  - **Option A**：5 分钟自定义域名 CNAME + `cloudflare_cache_worker_slimshi.js`（活 Neon 存档不动）。
  - **Option B**：Lighthouse 一键 `deploy_lighthouse_slimshi.sh` + `serve_prod_slimshi.py` + `Caddyfile_slimshi`。
  - **Option C**：`Dockerfile_slimshi` 丢容器平台。
- 细节与决策矩阵：`docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md`。

---

## 四、性能压测前后对比（晨读版）

| 项目 | 12-08 夜间早期 | 12-10 清晨收官 |
| --- | --- | --- |
| 首次进图 | 首条大鱼 / 过秤可能临场编译 | 幕布门禁 + live-bake；`NewProg = 0` |
| 标题页冷启动 | 默认钓场抢在 `#title` 前，存在卡死 `#boot` 的风险 | 标题先出 + `BOOT_HARD_MS` fail-open；对抗式 **`8/8 < 0.5s`** |
| 字体 | 分片草书/衬线异步到达，同屏混字重 | 单文件预加载统一 WOFF2，`6,029` glyphs，`missing_game_cjk = 0` |
| 阴影 / GPU | 高频无脑 `shadowMap` 更新 | 按需刷新；**50 次切换零 GPU 泄漏** |
| 弱机 | 高级水面在软件路径过重 | SwiftShader 多档减负仍在 |
| 资源完整性 | 高速迭代最怕 404 | `pack --no-zip` **`missing assets: 0`**；资产队列 **64/64** |
| 触控 / 折叠 | 信息与操作互压；无折叠几何 | 五模 + 14 视口；顶栏胶囊 `0px` 抖；右下主键优先 |
| 社交一致性 | 偷/煮可能把鱼复活回塘 | `/api/cook` `/api/steal` hardened，**`213/213`** |
| 大鱼帧时 | 偶发池未命中 / 新 shader | `big_fish_profiler --strict` **`7/7`**，`PoolMiss=0 NewProg=0 >33ms=0` |

---

## 五、四支柱门禁与静态校验（本晨标准）

> 迭代用 `--quick`，**每次 `git push` 前必须 `--full`**。Skill：`.cursor/skills/fida-prepush-qa-slimshi/SKILL.md`。临时目录只许 `fida/tmp_work_slimshi/`。

```bash
python3 -u tools_slimshi/prepush_master_qa_slimshi.py --url http://127.0.0.1:8820/ --full
```

| 支柱 | 命令 / 范围 | 绿灯 |
| --- | --- | --- |
| **A stutter** | 41 鱼种 × 全部钓具 × 全部界面 | 热身后无卡顿尖峰 |
| **B clipping** | 宠物 / 起鱼 / reveal 唇夹 / 缸塘 / 厨盘 | 零穿模 |
| **C responsive** | **14 视口 × 5 操控模式** | 零遮挡 / 零消失 / 零畸形 |
| **D gates** | 下列子门禁全部绿 | 见下 |

**支柱 D 子门禁：**

- `adversarial_boot_guard_slimshi.py` → **`8/8`，`#title < 0.5s`**
- `all_methods_smoke_guard_slimshi.py` → **`16/16`**
- `big_fish_profiler_slimshi.py --strict` → **`7/7`，`PoolMiss=0 NewProg=0 >33ms=0`**
- `social_test_slimshi.py` → **`213/213`**
- `fonts_slimshi/font_audit_slimshi.py` → **`0 missing`**
- `pack_slimshi.py ./tmp_work_slimshi/pack_check --no-zip` → **`0 missing`**（随后 `shutil.rmtree`）
- 50-transition 零 GPU 泄漏审计
- `check_imports_slimshi.py` → `problems: 0`

任一红灯禁止 push。线上玩家零掉线，Neon / 鱼塘数据 100% 向后兼容。

---

## 六、明早原生打包速查

先设线上 API（内地请改成 Option A/B/C 域名）：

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

---

## 七、历史轮次备忘（12-08 / 12-09，仍有效、勿回退）

浓缩保留，便于晨审对照“什么是更早的骨架、什么是本夜新突破”：

- **Round 1（12-08）**：3D 山海沙盘、语义 HUD、进图幕布、偏振水面、live boards / ponds。提交 `866947d`、`0ff00b5`。
- **Round 2**：`C2` 无折角鱼线、沟渠防穿模、海钓鱼叉、`#armory` 双标签、私塘/巨缸同源拆分。提交 `024b141`、`dcb1b70`。
- **Round 3**：3A 第一人称手部、切水声学、手机双拇指、抄网/搭钩/鱼叉起鱼展台。提交 `96a3fcd`、`9e79458`。
- **Round 4**：早期 Pack 法线/构件挂载、Neon-safe 社交同步、Vercel analytics。提交 `c7e4ce4`、`e2312f7`、`8f55c6d`、`d6de002`。
- **Round 5 Fresh-Eyes**：SW 护栏、真正的 `BOOT_HARD_MS` fail-open、标题页轻量化（本夜 v19 仍遵守）。
- **Wave-4（12-09）**：零延迟偷鱼抄网、皇家巨幕馆 `4.15m × 1.32m`、苏式鱼塘 `6.3m × 4.3m`（28 尾）、Hover-to-Wheel。
- **Wave-5/6**：着色器内雨滴涟漪、花瓣竹叶、`#cond` 五档天时、镇馆鱼王金环、3D 摄影棚。提交 `dd477c4`。

这些模块都还在线上路径里；本夜是叠加，不是替换。

---

## 八、晨审建议

- 先看启动体感：`#boot → #title → #map → #curtain` 是否连贯、字体是否从第一帧就是统一 WOFF2。
- 再点六处做“第一眼验收”：
  1. `🎮 操控` 五模 + 折叠几何
  2. 顶栏磨砂胶囊（`速比 / 泄力 / 钓深`）与 `[H]` 抽屉
  3. `💰 赚钱/充值` 财富中枢
  4. 塘/缸 `🍳 下厨` / `💰 卖掉`
  5. 岸边六只 `.glb` 萌宠贴地 + 图鉴 / `#armory` 3D 转盘
  6. 打开资产总表确认 **`64/64，0 pending`**
- 内地分发只走 Option A（最快、活 Neon）或 Option B（最丝滑）或 Option C（容器）；完整步骤在 `CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md`。
- Push 前跑 `python3 -u tools_slimshi/prepush_master_qa_slimshi.py --url http://127.0.0.1:8820/ --full`，四支柱全绿再发。
