# Fida 钓场 — 交接文档（2026-12-06 晚）

给接手的人或 agent。先读这份，再读 `CHAT_REQUESTS_slimshi.md`（owner 全部原话）和 `GAME_DESIGN_slimshi.md`（玩法设计）。
旧的 `SESSION2/ROUND4/ROUND5_BACKLOG_slimshi.md` 是历史记录，部分已过时，以本文为准。

---

## 1. 这是什么

- 浏览器里的第一人称写实钓鱼游戏，three.js r160（在 `vendor_slimshi/` 里，本地文件），ES modules，**没有构建步骤**，改完刷新就生效。
- 题材来自团队群聊的玩笑：钓上来的是 data，"Fida 指数"，质检 skill 是鱼线（太垃圾会断，太强鱼不咬），富姐买下 Surge 鱼塘，等等。对应关系在 `GAME_DESIGN_slimshi.md`。
- 钓法：台钓（tai）、路亚（lure）、海钓（sea，船上）、飞蝇（fly）、冰钓（ice），另有偷邻居鱼塘（raid）。
- 钓点：ditch、reservoir、villa、surge、harbor、stream、ice、coast、neighbor。
- 其他系统：烹饪（厨房，13+ 道菜）、水族馆、图鉴、每日任务、钓赛、拍照模式、渔具店、可选的社交服务器（账号/排行榜）。
- owner 对质量的要求：**GTA-6 / 3A 标准**，"丝滑流畅、不抽动、不遮挡、能顺利完成"。不接受没实测就说"做完了"。

## 2. 怎么跑

```bash
cd fida_fishing_game_slimshi
python3 tools_slimshi/serve_slimshi.py 8812 127.0.0.1      # 不能双击 index.html（ES 模块、GLB 不能从 file:// 加载）
# 带账号服务器：python3 tools_slimshi/serve_slimshi.py 8812 127.0.0.1 --social
```

- `http://127.0.0.1:8812/`：玩家模式。
- `?dev=1`：开发者模式（单独存档、最高段位、全部解锁、F2 面板）。在面板的"下一口"选鱼种和尺寸；也可以在图鉴里点任意鱼，设成下一口。
- `?manual&dev=1`：给脚本用的手动步进模式（不跑 RAF）。
- `?q=low|medium|high`：画质。`?lang=en`：英文。
- `?hands=1`：把已经关掉的第一人称手临时打开（只作对比用，见 §5）。

## 3. 代码地图（`js_slimshi/`，76 个模块）

| 区域 | 文件 |
|---|---|
| 入口、主循环 | `main_slimshi.js`（预加载贴图和扫描模型，帧循环，`window.__fida` 测试句柄） |
| 游戏状态、相机、收鱼 | `game_slimshi.js`（相机、取景、抄网 `netAnim`、甩鱼上岸 `swingLand`、卸力 `applyDrag`、PiP 画中画） |
| 各钓法 | `modes_slimshi.js`（台钓、路亚、共用搏鱼模型 `createFight`）、`modes2_slimshi.js`（飞蝇、冰钓）、`sea_slimshi.js`（海钓） |
| 竿、线、轮 | `rod_slimshi.js`、`line_slimshi.js`（每 10 m 换色）、`reels_slimshi.js`（摇柄在左，`handleSide: -1`）、`tackle*_slimshi.js`、`seagear_slimshi.js`、`gear_slimshi.js`（竿/线/钩强度） |
| 鱼 | `fish_slimshi.js`（参数化鱼体 + 画布画鱼皮，**中鱼时现场生成**，见 §6.1）、`seafood_slimshi.js` |
| 持竿位置 | `body_slimshi.js` 的 `HOLD` 和 `holdBase`（手关掉之后仍决定鱼竿在画面里的位置） |
| 世界 | `spots*_slimshi.js`、`places_slimshi.js`、`terrain_slimshi.js`、`water_slimshi.js`（海浪随一天的时间变化）、`sky_slimshi.js`、`scan_slimshi.js`（扫描岩石/道具）、`nature/life2/critters` |
| 界面 | `ui_slimshi.js`、`rail_slimshi.js`（右侧两组带文字的按钮栏）、`layout_slimshi.js`、`fighthud_slimshi.js`、`hints/coach` |
| 声音 | `audio_slimshi.js`、`audiotex_slimshi.js`、`audiotexworker_slimshi.js`、`music_slimshi.js`、`seasound_slimshi.js`（全部代码合成，没有音频文件） |
| 收获 | `reveal_slimshi.js`（称重展示）、`photo_slimshi.js`、`meta_slimshi.js`、`profile_slimshi.js`（localStorage 存档）、`aquarium_slimshi.js` |
| 厨房 | `cook*_slimshi.js`、`recipes*_slimshi.js`、`recipekit_slimshi.js`、`dishes_slimshi.js`（进厨房才加载素材） |
| 社交服务器 | `server_slimshi/`（Python 标准库 + sqlite）。**`server_slimshi/data_slimshi/` 是真实数据库，不要外传、不要提交** |

**测试句柄** `window.__fida`：`{engine, game, ui, profile, input, THREE, bus, photo, meta, music, sfx, sim, tick, step, hold, aim, key, state}`。
- `profile.devTarget = {id, len}`：指定下一条鱼的种类和长度（cm）。
- `game.mode`：当前钓法，有 `state`、`fight`、`forceHook()`（要先真的抛竿或下饵才有效）。
- `game.injectSpace / injectT / injectR / injectTwitch`：模拟按键。

## 4. 工具（`tools_slimshi/`）

| 工具 | 用途 |
|---|---|
| `check_imports_slimshi.py` | 检查模块导入，**每次改完必须是 `problems: 0`** |
| `regress_slimshi.py OUTDIR [URL]` | 13 组钓点 × 钓法，从到场跑到钓上一条鱼。`ONLY=harbor/sea,stream/fly` 只跑部分 |
| `smoke_slimshi.py URL [spot,mode ...]` | 快速冒烟：进每个钓点，报页面错误 |
| `endgame_slimshi.py`、`audit_slimshi.py`、`probe_slimshi.py`、`perf_slimshi.py`、`ui_probe_slimshi.py`、`cook_probe_slimshi.py` | 收鱼、截图审查、性能、界面重叠、厨房 |
| `assert_slimshi.py`、`gripcheck`、`leadbox`、`griplab` | 手部检查，手关掉以后作废（除非加 `&hands=1`） |
| `pack_slimshi.py OUT [--public] [--web] [--webp] [--desktop] [--with-server] [--portal X]` | 打包，见 §7 |
| `serve_slimshi.py PORT [BIND] [--social]` | 无缓存静态服务器 |
| `make_template_slimshi.py . <skill>` | 从游戏重建设计 skill 的模板 |

无头测试：Playwright + Chromium。原机器没有显卡，用的参数是 `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`，每帧要 1–3 秒，所以用 `__fida.tick()` / `sim(秒)` 只算不画，只在截图时 `step(1)`。**在有显卡的本地机器上可以去掉 swiftshader，性能数字也才真实**（SwiftShader 会掩盖着色器编译的耗时）。

## 5. owner 的规矩和偏好（必须遵守）

- 给 owner（slimshi）建的每个文件和文件夹，名字都以 `_slimshi` 结尾。
- 不要 `pkill`。停服务器只按它自己的 PID。原机器上 :8810 是别人的服务。
- 提交信息要完整、诚实；文末署名按当时环境的要求加。
- 改文件先读再写，**不要在字符串或标识符里做批量重命名**（曾经因此丢过 14 个文件）。
- 下载的东西视为不可信：放进单独文件夹，用 `python -I` 处理。不要打印或提交任何密钥。
- 控制 CPU：同时最多约 6 个 agent，每个 agent 同一时间只开 1 个无头浏览器，命令加 `nice -n 10`。
- 报告要说实话：没听过的声音、没测过的平台、没跑完的回归，都要明说。截图要自己真看过再引用。
- 用中文和 owner 沟通。
- **第一人称的手已经按 owner 的要求关掉**（多轮重做仍不满意）。不要再加回来，除非 owner 主动要求。代码还在 `body_slimshi.js` / `arms_slimshi.js` / `contact_slimshi.js` / `gripfit_slimshi.js`。厨房里的手（`cookhands_slimshi.js`）还在，要不要去掉 owner 没回复。
- 具体偏好：浮漂最上面是红色，可以换皮肤；路亚和海钓的摇柄在**左边**；卸力随时能调（Q/E，按钓法保存）；海钓不会断竿；最好的装备能钓上所有鱼；鱼竿放在画面居中偏右一点。

## 6. 还没解决的问题（按优先级）

### 6.1 中大鱼中鱼和收鱼时卡顿（owner 的头号抱怨，**没修**）

原因已经找到，修法是：**到一个钓点时，在后台把这里会出现的鱼和要用到的着色器都准备好**；不要等中鱼时现做，也不要开局一次做完所有鱼。

1. **中鱼时才现场生成鱼**。`hookedModel()` → `buildFish()` 每次都重算几何体，新建约 15 个材质再合并，每条 60–200 ms（实测：giant 188、bluefin 157、yellowtail 190、grouper 198，重复生成也要 60–100）。在 `fish_slimshi.js` 里按 `look|detail` 缓存生成好的部件，每条鱼拿一个共享几何体和贴图的副本，材质和游动参数各自独立。`dispose()` 要跳过共享的几何体。注意：`cook_slimshi.js` 的 `layFinsFlat` 会原地改鱼的几何体，下锅的鱼要自己复制一份。
2. **路亚生成两次**：`followers()` 在鱼开始跟饵时生成一条，中鱼时 `R.hook()` 又生成一条。改成把跟饵那条直接传给 `R.hook(c, model)`。海钓铁板在中鱼时才生成，改成鱼开始咬时就生成。
3. **鱼皮贴图被扔掉又重新上传**：skin 缓存的贴图没有标 `userData.shared`，换钓点或收鱼时被 `disposeTree` 释放掉。标上即可。
4. **着色器在第一次画的时候才编译**：真显卡上每个程序 50–500 ms。实测中一条 bluefin 新增 2 个程序；第一次出抄网，程序数从 27 涨到 57 再到 60。
   - 新建 `warmup_slimshi.js`：到钓点后，趁空闲把本钓点的鱼、抄网、称重界面的材质放进一个离屏场景，灯光和环境与实际绘制时一致，用 `renderer.compileAsync(scene, camera)` 预编译。
   - 在 `bus.on('spot-loaded')` 里调用它。
5. **称重界面**（`reveal_slimshi.js` `R.show`）：
   - 克隆鱼材质时丢了 `onBeforeCompile`（three r160 的 `Material.copy` 不复制它），于是编译成新程序，而且称重时鱼的弯曲动画也失效了。克隆时要把 `onBeforeCompile` 和 `customProgramCacheKey` 一并带上。
   - 表盘 512×512 画布在数字跳动时几乎每帧重画并重新上传。降到 10 Hz，或者只重画读数那一层。
6. **不释放**：`R.clear` 和各钓法的 `finishLanding` 只把鱼从场景里移走，不释放几何体和材质。大鱼用的是 72×48 的高精度身体，显存会一直涨，之后出现随机卡顿。
7. **存档**：`profile_slimshi.js` 的 `save()` 有 200 ms 防抖，但每次都把整个存档（包括水族馆里所有鱼的完整数据）转成字符串。每次收鱼会触发好几次，耗时还没测。

验收标准：在真显卡上，从中鱼到回到水边，没有一帧超过 33 ms；预热之后中鱼和收鱼时新增的着色器程序为 0。

### 6.2 大鱼的抄网太小；大海鱼要用鱼钩/鱼叉（**没做**）

- 有一个"按鱼的大小缩放抄网"的半成品，不在线上：原机器 `/tmp/fida_r7_slimshi/gaff_slimshi/game/js_slimshi/net_slimshi.js` 的 `net.fitTo(lengthM)`。
  - 失败点：1.2 m 的鱼尾巴和鳍穿出网兜；网放大后网眼也跟着变粗，看着太大。
  - 修法：在网圈自己的坐标系里摆鱼，让鱼身真的弯起来；网眼贴图的重复次数乘 1/s。
- 计划：
  - 淡水和路亚约 1.2 m 以下的鱼，用按鱼大小缩放的抄网；
  - 海钓 8–40 kg 的鱼，用船钩，从鱼头后方钩住提上船；
  - 蓝鳍金枪和马林鱼，用鱼叉或活头鱼钩加尾绳，把鱼固定在船边，不提上来。
  - 依据：美国 50 CFR 635.19，这些工具只能用在已经用竿钓住、拉到船边的鱼上。
- 所有新几何体和材质都在加载时建好，并纳入 6.1 的预热。

### 6.3 镜头和画面

- `feel_slimshi.js`：每场搏鱼全程都有一层持续的镜头抖动，频率约 22 Hz。建议改动还没应用：
  - `const tt = F.t * 22;` → `F.t * 9`
  - `floorTrauma = 0.08 + r * 0.22 + …` → `r * 0.12 + (f.behaviour === 'run' ? 0.12 : 0) + (f.paying ? 0.08 : 0)`
- 船上视角太晃：harbor 的海浪 amp 是 0.85，3 秒内起伏 1.4–2.4 m。
  - 可以把 `boat_slimshi.js` 里的 `roll: -st.r * 0.6, pitch: st.p * 0.4` 改成 `0.4 / 0.3`；
  - 或者把 `spots_slimshi.js` `buildHarbor` 的 amp 降到约 0.6；
  - 或者给眼睛的起伏加一层像膝盖一样的缓冲。
- 海钓搏鱼时鱼竿太陡，会穿进顶部菜单（`sea_slimshi.js` 的 pitch/rail 逻辑）；鱼竿方向还会跟着船的横摇摆。
- 飞蝇：等待和漂流时软木把和轮子在画面下方正中显得很大。下垂的松线只是两点折线，不是真的绳子，也不碰水。
- 冰钓：鱼竿横在画面下方正中，部分被底部提示面板挡住。
- 台钓搏鱼时竿的抖动平均 1.27 mm/帧²，超过 1 mm 的目标。主要是抬竿时握点跟着竿走（玩家在动竿）。
- 摇柄在左边：代码里已经是左边，但纺车轮和水滴轮还没截图确认（纺车轮的摇柄被线杯挡住了）。

### 6.4 其他

- 手机尺寸（360–390 宽）：海钓画中画被探鱼器盖住；冰钓的闪光探鱼器和画中画太大；底部提示偶尔和浮漂重叠。
- 声音全是测量做出来的，**没人真听过**。试听对比文件在原机器 `user/slimshi/fida_share_slimshi/audio_listen_slimshi/`（先听 1、8、9）。各种线材的增益和 EQ 在 `audio_slimshi.js` 的 `LINEKIND` 里。
- 厨房：扇贝、鱼汤、红烧、虾类还有穿模，详见 cook2 的报告要点：扇贝 −26.8 mm、鱼汤 −26 mm、红烧 −16.8 mm、虾的夹取 8–13 mm。
- Windows 桌面版和 Windows 启动器从来没在 Windows 上跑过。
- 有一次全量回归在第一张截图卡了 300 秒，原因没查明（可能是 SwiftShader 画面积压）。
- 设计 skill（原机器 `/root/.tclaude/skills/fishing-world-design_slimshi`，git，最新 tag v6.1）这一轮还没重建和打新 tag。

## 7. 打包和发布（命令）

```bash
# 公开网页版（虚构名字，去掉内部名字，WebP 压图；--with-server 不加时会去掉登录/榜单入口）
python3 tools_slimshi/pack_slimshi.py OUT --public --web --webp
# 保留真实名字的网页版（owner 说过不需要匿名化，这一版也能用）
python3 tools_slimshi/pack_slimshi.py OUT --web --webp
# 带账号服务器（VPS 用）
python3 tools_slimshi/pack_slimshi.py OUT --with-server
# 桌面版（Electron，Steam 用），见 release_slimshi/desktop_slimshi 和 steam_slimshi/STEAM_GUIDE_slimshi.md
python3 tools_slimshi/pack_slimshi.py OUT --public --desktop
```

- 公开版的名字表：`release_slimshi/public_names_slimshi.json`（青溪钓场等）。**owner 还没批准这些名字**，也没做商标检索。
- 打包完会自检：资源缺失 0、内部名字残留 0，否则退出码是 1。
- 发布指南：`release_slimshi/README_slimshi.md`、原机器 `user/slimshi/publish_slimshi/PUBLISH_slimshi.md`（傻瓜版）、原机器 `user/slimshi/fida_share_slimshi/SHARE_AND_PUBLISH_slimshi.md`（分享、公开和盈利）。
- 2026-12-06 实测（这一轮最后改动之前的代码）：公开网页包 515 个文件、70.6 MB，冷启动到标题画面 47.8 MB，页面错误 0。

## 8. 这一轮（Round 7–8，2026-12-05/06）做完的

- 中大鱼的旧卡死：鱼皮画布加 `willReadFrequently`，第一条大鱼生成从 33 s 降到 0.3 s；手部计算限到 8 Hz（手关掉后不再计算）。
- 卸力随时可调（Q/E，按钓法保存）；海钓不断竿；最强装备能钓上所有鱼。实测：65.7 kg 巨物用台钓 24 s，26.4 kg 鰤鱼用路亚 24 s，301.6 kg 蓝鳍用海钓 92 s。
- 活饵下沉更快；海浪随一天的时间变化（03:00 振幅 0.40，13:00 振幅 0.83）。
- 鱼线每 10 m 换一种颜色；飞蝇线在没有手时从轮子顺着导环出线，下面垂一段松线。
- 声音：按调研重做了线切水、导环摩擦和四种轮子的卸力声，三种线材的声音也各不相同。
- 右侧按钮栏：每个按钮都有文字；钓鱼相关的在右侧一列，地图和 meta 相关的是右上角的大图标；不再来回切换布局。
- 开发者模式：可以在图鉴里点鱼设成下一口。
- 厨房：鱼的熟度质感和摆盘改进，穿模从 145 处降到 69 处；厨房素材改为进厨房才加载。
- 关掉第一人称的手；所有鱼竿移到居中偏右；海钓鱼竿不再抖（相机先更新，再摆竿；等待时最大跳动 35 mm 降到 0.06 mm）；摇柄动画加了缓动，不再一顿一顿。
- 公开包：内部名字残留清零（鱼牌编号前缀 `task_` 改成 `lot_`）；纯网页版去掉了 `/api` 的 404。
- 验证：最后的改动之后，5 种钓法各回归钓上一条鱼，没有错误；**13 组的全量回归没有在最终代码上跑过**。

## 9. 迁移时注意

- 要带走：整个 `fida_fishing_game_slimshi/`（约 174 MB）。
- 不要带走或外传：`server_slimshi/data_slimshi/`（真实用户数据库）和各处的 `__pycache__/`。
- 可选：设计 skill（原机器 `/root/.tclaude/skills/fishing-world-design_slimshi`，git 仓库）；快照（原机器 `/root/.cache/fida_snapshots_slimshi/`）。改手之前的快照是 `before_nohands_slimshi.tar.gz`。
- 原机器的 `/tmp/fida_r7_slimshi/` 里是这一轮各子任务的工作副本、截图和探针脚本。`/tmp` 可能被清掉，需要的话现在就拷走。
- 在新机器上：
  1. 装 Python 3 和 Playwright（`pip install playwright && playwright install chromium`）；
  2. 有显卡就不用 swiftshader 参数；
  3. 有的工具写死了 :8812，要么用 8812 起服务，要么传 URL 参数。
