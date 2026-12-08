# Fida 钓场 (`fishing-game/fida`) — 完整工程交接文档 (Agent Takeover Handoff)

> **交接更新时间**：2026-12-08 23:10 (UTC+8)
> **仓库根目录**：`/Users/slimshi/VSCode/Tencent/fishing-game/fida`
> **线上远端**：`origin` → `git@github.com:Slimshilin/fida.git`（主分支 `main`，备份分支 `nightly-3a-overhaul`）
> **本地联机开发服务**：`http://127.0.0.1:8820/`（进程 `python3 tools_slimshi/serve_slimshi.py 8820 127.0.0.1 --social`，PID `23403` 常驻勿杀）

---

## ✅ 当前状态总览（Wave-1 + Wave-2 + Wave-3 已全量合入并通过全部 6 道红队与性能硬门禁）

1. **首屏、字体覆盖与抗卡死状态（100% 绿灯）**：
   - 实测冷启动进入 `#title` 仅 **`441 ms`**（远低于 `< 1.0s` 目标；`low=414ms / medium=423ms / high=414ms`），Service Worker 缓存版本已升级至 **`fida-slimshi-v6`**（自动驱逐旧版缓存）。
   - **中文字体二进制全量封口**：下线缺字残片并补齐 `Noto Serif SC`（`400/600` 正文汉字覆盖率 **`100.0%`，`0` 缺字**）与 `Ma Shan Zheng` 扩展切片（含 `的 U+7684` 等高频字，共 `351` 个 `*_slimshi.woff2` 零孤儿、零坏链）。
   - `adversarial_boot_guard_slimshi.py` **`8/8 PASSED`**；`big_fish_profiler_slimshi.py --strict` 七大硬件 GPU + 实时 WebAudio + 对象池争用场景 **`7/7 PASS`**（`AudioContext = running`、`PoolMiss = 0`、`NewProg = 0`、`>33ms = 0`、`errs = 0`，最高单帧工作耗时仅 `17.20 ms`）；`#curtain` 增设无条件 `setTimeout` Fail-open 守护；`social_slimshi.js` 中鱼钩票上报延迟 `32 ms` 避开中鱼关键帧 IPC。
2. **Wave-3 核心交付摘要**：
   - **渔具中心 `#armory` v2 工业棚拍全系换装 + 3D 微距双模精修**：全量接入 44 张 `#E8ECF0` / `#2B313A` 商业微距单反棚拍单品图（覆盖路亚竿 `UL~H`、海钓铁板/波爬/金枪立钓竿、飞蝇竿、冰钓竿、纺车/水滴/鼓式/飞蝇/冰钓轮、全系主线/拟饵/立漂/裸钩/鲜活饵/硅胶抄网/316 搭钩/流金钛翼三叉戟），配合多视口零重叠 HUD 布局与可爱小锦鲤过渡加载器。
   - **Pack K1–K6 共 24 张纯 3D 厨房料理、起鱼器与临水岸沿 PBR 微距贴图实装**：全量挂载清蒸/红烧/香煎/烤炙熟鱼表皮、刺身肌节/鲑鳟雪花纹/松鼠翻花/蒜瓣白肉切面、湘式双色剁椒酱堆+法线、麻辣烤鱼红油、浓醇奶白鱼汤/清蒸琥珀豉油/刨冰碎晶床+法线、纯黑去底透明硅胶蜂窝抄网镂空+法线、钛金三叉戟凹槽金属与蓝宝石滚花套筒法线、临水湿润老杉木板/青石岸沿/溪流苔石法线；当前 `assets_slimshi/custom_slimshi/` 共 **`482` 张 `*_slimshi.jpg` + `23` 张 `*_slimshi.png`（合计 `505` 张）**，打包器校验 **`1183` 文件、`missing assets: 0`**。
   - **零计数 `InstancedMesh` 预热加固**：`warmup_slimshi.js` 对初始 `count = 0` 的 `InstancedMesh`（如 `walkshore_slimshi.js` 海鸟群）统一注入单位实例矩阵参与异步编译与微渲染，彻底消除海港作钓中途首次刷出饵球海鸟时的着色器编译抖动（`NewProg = 0`）。
3. **当前生效的生图提示词文档（已清理废弃旧表）**：
   - `docs_slimshi/ASSET_PROMPTS_ARMORY_STUDIO_CATALOG_slimshi.md`：`#armory` 渔具中心工业级微距棚拍生图总目录（v2 物理比例修正版，`Pack A–K`，全部 44 张 v2 棚拍单品已落盘挂载）。
   - `docs_slimshi/ASSET_PROMPTS_3D_KITCHEN_AND_MICRO_V2_slimshi.md`：`Pack K1–K6` 共 24 张 3D 厨房料理、硅胶抄网/钛金三叉戟与 `0.2m` 临水岸沿无缝正交微距 PBR 贴图总手册（v2 防串味精校版，已全量落盘挂载）。
   - `docs_slimshi/ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md`：`Pack 17–24` 纯 3D 模型微距 UV / 法线 / 镂空贴图总表（`Pack 20–24` 已挂载生效；`Pack 17–19` 为 v2 严格真骨鱼生物物理规范备选提示词）。
   - `docs_slimshi/ASSET_PROMPTS_OVERNIGHT_MASTER_slimshi.md`：早期主批次提示词归档参考。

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
   - Gate 1：`python3 -u tools_slimshi/check_imports_slimshi.py` → `problems: 0`；`python3 fonts_slimshi/font_audit_slimshi.py` → `Noto Serif SC` `0` 缺字、`Ma Shan Zheng` 含 `的 (U+7684)`
   - Gate 2：`python3 tools_slimshi/ui_probe_slimshi.py --url http://127.0.0.1:8820/ --sizes 360x640,390x844,667x375,844x390,1280x600,1440x900 --langs zh --screens title,spots,aquarium --hud none` → `issues total 0`
   - Gate 3：`python3 -u tools_slimshi/adversarial_boot_guard_slimshi.py --url http://127.0.0.1:8820/` → `8/8 PASSED`（冷启动 `< 1.0s`）
   - Gate 4：`python3 -u tools_slimshi/big_fish_profiler_slimshi.py --strict` → `7/7 PASS`（`AudioContext = running`、`PoolMiss = 0`、`NewProg = 0`、`>33ms = 0`、`errs = 0`）
   - Gate 5：`python3 tools_slimshi/social_test_slimshi.py` → `84/84 checks passed`
   - Gate 6：`python3 tools_slimshi/pack_slimshi.py ./tmp_work_slimshi/pack_w3 --no-zip` → `missing assets: 0`（随后 `shutil.rmtree('./tmp_work_slimshi')` 清空）+ 单标签页真实浏览器冒烟校验后立即 `unlock + close`
   - Commit Message 必须包含五段：`[用户需求 / Owner Requirements]`、`[已实现内容 / Implemented Features]`、`[实现方法 / Technical Approach]`、`[待实现步骤 / Pending Next Steps]`、`[潜在风险与防控 / Risks & Mitigations]`。

---

## 🗺️ 二、近期 Commit 演进栈与核心模块地图

| Commit | 说明与状态 |
| :--- | :--- |
| **Wave-3 最新提交（本次 `HEAD`）** | 全量合入 Wave-3：字体二进制 100% CJK 封口（`Noto Serif SC` `0` 缺字 + `Ma Shan Zheng` 补齐 `的`）、`#armory` 44 张 v2 工业棚拍单品图与 `Pack K1–K6` 共 24 张 3D 厨房/抄网/三叉戟/临水岸沿 PBR 微距贴图全量实装、零计数 `InstancedMesh` 预热与 `#curtain` 无条件 Fail-open 守护、中鱼钩票上报 32ms 错峰、升级 `sw_slimshi.js` 至 `v6`，6 道硬门禁（含 7/7 硬件 GPU + WebAudio 性能门禁）全绿。 |
| `a31b36d` | Wave-2：完成第二轮水色水墨 UI 统一、挂载 `Pack 20–24` 共 19 张 3D 钓具微距贴图、清退 `Pack 17–19` 瑕疵贴图并升级 `sw_slimshi.js` 至 `v5`。 |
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

1. **按需复刷 `Pack 17–19` 真骨鱼活体微距 UV 贴图**：`#armory` 44 张 v2 工业棚拍单品图与 `Pack K1–K6` 24 张 3D 厨房/起鱼器/临水岸沿 PBR 贴图均已全量落盘挂载；若后续希望进一步升级活鱼虹膜、胶原鱼鳍与珍珠母鳃盖，可直接使用 `docs_slimshi/ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md`（及 `docs_slimshi/ASSET_PROMPTS_3D_KITCHEN_AND_MICRO_V2_slimshi.md` 末尾跳转说明）中已加固生物物理约束的 `Pack 17–19` 提示词（每 2 个 Pack 新开对话防串味），验收无横瞳/无竹节感后再行挂载。
