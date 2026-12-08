# Fida 钓场 (`fishing-game/fida`) — 完整工程交接文档 (Agent Takeover Handoff)

> **交接更新时间**：2026-12-08 18:30 (UTC+8)
> **仓库根目录**：`/Users/slimshi/VSCode/Tencent/fishing-game/fida`
> **线上远端**：`origin` → `git@github.com:Slimshilin/fida.git`（主分支 `main`，备份分支 `nightly-3a-overhaul`）
> **本地联机开发服务**：`http://127.0.0.1:8820/`（进程 `python3 tools_slimshi/serve_slimshi.py 8820 127.0.0.1 --social`，PID `23403` 常驻勿杀）

---

## ✅ 当前状态总览（Wave-1 + Wave-2 已全量合入并通过全部 6 道红队与性能硬门禁）

1. **首屏与抗卡死状态（100% 绿灯）**：
   - 此前 `3948cad` 的首屏死锁与 `fishloader_slimshi.js` 微任务递归问题已在 Wave-1（`84ad14f`）彻底根治，并在 Wave-2 完成全链路加固。
   - 实测冷启动进入 `#title` 仅 **`444 ms`**（远低于 `< 1.0s` 目标），Service Worker 缓存版本已升级至 **`fida-slimshi-v5`**（自动驱逐旧版缓存）。
   - `adversarial_boot_guard_slimshi.py` **8/8 全通过**；`big_fish_profiler_slimshi.py` 五大巨物全流程 **`NewProg = 0`、`>33ms = 0`、`0` 404/报错**（最高单帧工作耗时仅 `12.90 ms`）。
2. **Wave-2 核心交付摘要**：
   - **代码与体验精炼**：下线冗余模块 `js_slimshi/gyotaku_slimshi.js`（当前共 `97` 个 JS 模块），全面打磨 `#armory` 渔具展台、`#cook` 厨房料理、`#izakaya` 深夜渔庄、`#dex` 图鉴、遛鱼张力 HUD、移动端磁吸控件、3D 天空/水面/钓场细节及云端 `db_clean_slimshi.py` 兼容清理。
   - **3D 微距贴图挂载与质检清退**：
     - **已保留并实装挂载 `Pack 20–24` 共 19 张精密钓具/线组/竿轮 3D 微距贴图**（锻打金铂钩条、赤金绑钩线结+法线、八字转环、卷铅皮座、半透明硅胶太空豆、12 编 PE 螺旋编织漫反射+法线、碳线水珠粗糙度+弯月面法线、导环绑线滴胶 SiC 图集+法线、手竿玉口防抱死环、纺车轮钛金过线轮与飞轮臂、线杯阶梯唇口法线、微调旋钮激光刻度+法线、碳纤泄力片与T型排线器图集）。
     - **已清退 `Pack 17–19` 共 11 张未挂载且存在 AI 生物结构瑕疵的鱼体局部贴图**（山羊横瞳、岩浆火光、爬行动物鸡皮疙瘩、粗竹筒鳍条），当前 `assets_slimshi/custom_slimshi/` 共 **`415` 张 `*_slimshi.jpg` + `22` 张 `*_slimshi.png`**，与 `js_slimshi/customtex_slimshi.js` 注册表 1:1 严格对齐（`0` 孤儿文件、`0` 404）。
3. **当前生效的生图提示词文档（已清理废弃旧表）**：
   - `docs_slimshi/ASSET_PROMPTS_ARMORY_STUDIO_CATALOG_slimshi.md`：`#armory` 渔具中心工业级微距棚拍生图总目录（v2 物理比例修正版，`Pack A–K`，含已落盘 11 张单品盘点与待生单品矩阵）。
   - `docs_slimshi/ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md`：`Pack 17–24` 纯 3D 模型微距 UV / 法线 / 镂空贴图总表（其中 `Pack 20–24` 已挂载生效；`Pack 17–19` 已升级为 v2 严格真骨鱼生物物理规范：强制 `0.25 mm` 发丝级胶原鳍条与顺滑扇贝外缘、光滑无鳞银橄榄真骨鱼表皮与温润珍珠母光泽、严格正圆/微水滴真骨鱼瞳孔 `NEVER a slit pupil!`）。
   - `docs_slimshi/ASSET_PROMPTS_OVERNIGHT_MASTER_slimshi.md`：早期主批次提示词归档参考。
   - *(注：已淘汰合并的旧表 `ASSET_PROMPTS_NEXT_MEGA_BATCH_slimshi.md`、`ASSET_PROMPTS_REMAINING_ALL_slimshi.md`、`MORNING_ASSET_WISHLIST_slimshi.md` 已从仓库移除。)*

---

## 🔒 一、机主铁律与工程红线（NON-NEGOTIABLE，接手必读！）

1. **沟通语言**：全程使用中文向机主汇报，坦诚直接、不粉饰未实测通过的结果。
2. **临时文件零弹窗规范**：
   - 严禁读写 `/tmp/...`（会触发沙盒权限审批卡死无人值守任务）；所有临时构建、`PYTHONPYCACHEPREFIX`、`TMPDIR` 与打包输出一律放在 `/Users/slimshi/VSCode/Tencent/fishing-game/fida/tmp_work_slimshi/` 下，用完通过 Python `shutil.rmtree('./tmp_work_slimshi', ignore_errors=True)` 清理。
3. **文件命名与资产保护铁律**：
   - 所有新增代码、贴图、脚本、文档、目录 **必须以 `_slimshi` 结尾**（仅 `README.md`, `index.html`, `vercel.json`, `api/index.py`, `.gitignore`, `.vercelignore` 豁免）。
   - **绝对禁止删除** `/Users/slimshi/VSCode/Tencent/fishing-game/slim-web-design_20261203-1208_slimshi.zip`。
4. **进程管理与防发热铁律**：
   - **严禁执行 `pkill` 或 `killall`**！只能通过精确 `PID`（`kill <pid>`）回收自己拉起的测试进程（切勿杀常驻开发服 PID `23403`）。
   - 使用 `cursor-ide-browser` 验证时**最多只开 1 个标签页**，用完立即 `unlock` + `close`，确保残留 WebGL 标签页为 `0`。
5. **线上部署与 Neon PostgreSQL 数据绝对安全**：
   - 每次 `git push origin main` 必须保证线上玩家零掉线、云端 Neon Postgres 存档/鱼塘/排行榜数据 100% 向后兼容不丢失。
6. **提交前 6 道必过硬门禁与 5 段式 Commit**：
   - Gate 1：`python3 -u tools_slimshi/check_imports_slimshi.py` → `problems: 0`
   - Gate 2：`python3 tools_slimshi/ui_probe_slimshi.py --url http://127.0.0.1:8820/ --sizes 360x640,390x844,844x390,1280x600,1440x900 --langs zh --screens title,spots,aquarium --hud none` → `issues total 0`
   - Gate 3：`python3 -u tools_slimshi/adversarial_boot_guard_slimshi.py --url http://127.0.0.1:8820/` → `8/8 PASSED`
   - Gate 4：`python3 -u tools_slimshi/big_fish_profiler_slimshi.py` → `NewProg = 0`、`>33ms = 0`、`0` 404s
   - Gate 5：`python3 tools_slimshi/social_test_slimshi.py` → `84/84 checks passed`
   - Gate 6：`python3 tools_slimshi/pack_slimshi.py ./tmp_work_slimshi/pack_final --no-zip` → `missing assets: 0`（随后 `shutil.rmtree('./tmp_work_slimshi')` 清空）
   - Commit Message 必须包含五段：`[用户需求 / Owner Requirements]`、`[已实现内容 / Implemented Features]`、`[实现方法 / Technical Approach]`、`[待实现步骤 / Pending Next Steps]`、`[潜在风险与防控 / Risks & Mitigations]`。

---

## 🗺️ 二、近期 Commit 演进栈与核心模块地图

| Commit | 说明与状态 |
| :--- | :--- |
| **Wave-2 最新提交（本次 `HEAD`）** | 全量合入 Wave-2 UI/玩法/3D 精密材质升级、实装 `Pack 20–24` 共 19 张钓具微距贴图、清退 `Pack 17–19` 瑕疵鱼贴图并升级 v2 生物物理提示词、整理 `ASSET_PROMPTS_ARMORY_STUDIO_CATALOG_slimshi.md`、下线 `gyotaku_slimshi.js`、升级 `sw_slimshi.js` 至 `v5`，6 道门禁全绿。 |
| `84ad14f` | Wave-1：根治首屏/登录/钓大鱼卡顿、实装左竿牵鱼流动进度条、钛金三叉戟与 27 张高定新图。 |
| `3948cad` | 彻夜回归封板（含软件渲染减负、厨房音效、`84/84` 联机测试）。 |
| `d6de002` | 3A 彻夜大总装（贴图瘦身、`quality_advisor_slimshi.js`、`#curtain`、`#armory`、厨房三段式交互、`native_app_slimshi/`）。 |
| `8f55c6d` | Neon Postgres 社交同步、鱼塘防偷强警报、2.35m 深水观漂、沿岸漫步 `walkshore_slimshi.js`、深夜渔庄 `izakaya_slimshi.js`。 |

### 核心代码速查
- **启动与渲染核心**：`index.html`, `sw_slimshi.js`, `js_slimshi/boot_stub_slimshi.js`, `js_slimshi/main_slimshi.js`, `js_slimshi/core_slimshi.js`, `js_slimshi/warmup_slimshi.js`, `js_slimshi/optimize_slimshi.js`, `js_slimshi/customtex_slimshi.js`, `js_slimshi/scan_slimshi.js`, `js_slimshi/quality_advisor_slimshi.js`, `js_slimshi/fishloader_slimshi.js`
- **主循环与垂钓模式**：`js_slimshi/game_slimshi.js`, `js_slimshi/modes_slimshi.js`, `js_slimshi/modes2_slimshi.js`, `js_slimshi/sea_slimshi.js`, `js_slimshi/walkshore_slimshi.js`, `js_slimshi/sightfish_slimshi.js`, `js_slimshi/conditions_slimshi.js`, `js_slimshi/fighthud_slimshi.js`
- **水体、钓场与 3D 鱼/装备**：`js_slimshi/water_slimshi.js`, `js_slimshi/spots_slimshi.js`, `js_slimshi/spots2_slimshi.js`, `js_slimshi/spots3_slimshi.js`, `js_slimshi/spots4_slimshi.js`, `js_slimshi/fish_slimshi.js`, `js_slimshi/seafood_slimshi.js`, `js_slimshi/arms_slimshi.js`, `js_slimshi/rod_slimshi.js`, `js_slimshi/reels_slimshi.js`, `js_slimshi/tackle_slimshi.js`, `js_slimshi/seagear_slimshi.js`, `js_slimshi/line_slimshi.js`, `js_slimshi/net_slimshi.js`, `js_slimshi/gaff_slimshi.js`, `js_slimshi/reveal_slimshi.js`
- **UI、装备库、手机端与副玩法**：`js_slimshi/ui_slimshi.js`, `js_slimshi/slimui_slimshi.js`, `js_slimshi/armory_slimshi.js`, `js_slimshi/gearpreview3d_slimshi.js`, `js_slimshi/dexguide_slimshi.js`, `js_slimshi/mobile_slimshi.js`, `js_slimshi/layout_slimshi.js`, `js_slimshi/aquarium_slimshi.js`, `js_slimshi/cook_slimshi.js`, `js_slimshi/dishes_slimshi.js`, `js_slimshi/izakaya_slimshi.js`, `js_slimshi/contact_slimshi.js`, `js_slimshi/devtour_slimshi.js`
- **云端联机与社交后端**：`api/index.py`, `server_slimshi/http_slimshi.py`, `server_slimshi/api_slimshi.py`, `server_slimshi/cloud_store_slimshi.py`, `server_slimshi/db_clean_slimshi.py`, `js_slimshi/social_slimshi.js`

---

## 🎯 三、后续可选推进事项（供机主醒来后按需挑拣）

1. **按需生图补充 `#armory` 1 对 1 工业级单品图**：直接使用 `docs_slimshi/ASSET_PROMPTS_ARMORY_STUDIO_CATALOG_slimshi.md`（`Armory Pack A–K`，每 2 个 Pack 新开对话防串味），拖入后在 `GEAR_COUTURE_MAP` 绑定即可。
2. **按需重制 `Pack 17–19` 真骨鱼微距 UV 贴图**：直接使用已加固生物物理约束的 `docs_slimshi/ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md` 中 `Pack 17–19` 提示词重新生成，验收无横瞳/无竹节感后再行挂载。
