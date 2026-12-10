# 《Fida 钓场》代码架构与接手维护指南 (Architecture & Onboarding Guide)

本文档面向后续接手或协作开发的工程师，清晰说明项目的分层边界、数据流向、性能约束与开发规范。

---

## 1. 核心设计哲学

1. **零构建前端（Zero-Build Native ES Modules）**：
   - 浏览器通过 `index.html` 的 `<script type="importmap">` 直接加载 `vendor_slimshi/three/` 与 `js_slimshi/*.js`。
   - **没有 Webpack / Vite 转译黑盒**：改任何一行代码，浏览器刷新立即生效；线上环境由 `vercel.json` 边缘缓存直接加速分发。
2. **显存与帧率受控的程序化 + PBR 混合渲染**：
   - 所有可复用的 `BufferGeometry` 与 `Texture` 统一标记 `.userData.shared = true`；场景切换与鱼离场统一调用 `disposeTree(root)`（见 `js_slimshi/props_slimshi.js`），自动释放实例材质与非共享几何体而保留共享缓存。
   - 进入钓点时，`main_slimshi.js` 在每帧的资源预算内推进 `warmup_slimshi.js`。优先准备常见鱼种和指定目标，并在加载幕后用真实相机预绘钓场。玩家可以提前跳过，未覆盖的鱼种、材质或视角仍可能在游玩中首次绘制。可用 `tools_slimshi/big_fish_profiler_slimshi.py` 分别回放提早跳过后的巨鱼收鱼和正常入场后的抄网收鱼，查看新增程序及逐阶段帧时间。
3. **前后端解耦与多云存储透明适配**：
   - 客户端负责物理模拟与随机摇鱼，服务端（`server_slimshi/`）担任**无状态防作弊裁判 + 云存档中心**（上鱼领 `hook` 票据 -> 校验搏鱼时长与体长体重曲线 -> `land` 结算上榜）。
   - `server_slimshi/cloud_store_slimshi.py` 自动按环境变量透明切换 **Neon Postgres / Turso / Vercel Blob / 本地 SQLite**，业务层 `api_slimshi.py` 无需感知底层存储差异。

---

## 2. `js_slimshi/` 前端模块分层地图

### A. 引擎底座与主循环
| 模块 | 职责说明 |
|---|---|
| `main_slimshi.js` | 启动引导、帧步进主循环、双向自适应画质巡航器（Adaptive FPS Governor）、`window.__fida` 自动化测试句柄 |
| `core_slimshi.js` | WebGL2 渲染器、HDR `EffectComposer`（半分辨率双边 GTAO、体积光 Atmos、Bloom、画中画合成、调色）、距离裁剪与事件总线 `bus` |
| `customtex_slimshi.js` | 非阻塞异步加载 `assets_slimshi/custom_slimshi/` 高清无缝贴图，完备降级兜底 |
| `warmup_slimshi.js` | 进图按帧切片预热本钓点鱼模型几何、纹理上传与 HDR 渲染空间 Shader 预编译 |

### B. 玩法状态机、钓法物理与搏鱼系统
| 模块 | 职责说明 |
|---|---|
| `game_slimshi.js` | 单局会话总控：相机、环境时钟、打窝/炸鱼、自适应抄网/飞鱼/船钩/鱼叉收鱼动画、画中画相机调度 |
| `modes_slimshi.js` | 共用物理搏鱼引擎 `createFight` + **台钓**（调漂、顿口/黑漂/送漂信号）+ **路亚**（拟饵泳姿、水下障碍挂底、炸线解线） |
| `modes2_slimshi.js` | **飞蝇钓**（节拍甩竿、水面漂流、物理悬链松线）+ **冰钓**（手摇冰镩打洞、声呐探鱼器、冰钓点头漂与副洞自动冰钓架） |
| `sea_slimshi.js` | **远洋海钓**（铁板快抽 jig、活饵放流 live、海鸟饵球水面系波扒/铅笔 topwater、分层探鱼声呐） |
| `feel_slimshi.js` | 持竿受力微反馈与三档镜头震动滤波 |

### C. 钓具、线组与鱼体参数化建模
| 模块 | 职责说明 |
|---|---|
| `rod_slimshi.js` / `gear_slimshi.js` | 参数化等弧长受弯碳素鱼竿、导环/轮座建模、竿号调性与线钩匹配计算 |
| `line_slimshi.js` | 悬链/柔体鱼线解算、10 米五色 PE 线着色与导环穿线 |
| `reels_slimshi.js` / `tackle*_slimshi.js` / `seagear_slimshi.js` | 纺车轮、水滴轮、海钓鼓轮、飞蝇轮、冰钓轮及全系拟饵/浮漂/毛钩 3D 建模 |
| `net_slimshi.js` / `gaff_slimshi.js` | 按鱼体长自适应口径抄网、海钓 316 不锈钢船钩、巨型金枪鱼青铜镖鱼叉与尾绳 |
| `fish_slimshi.js` / `seafood_slimshi.js` | 40+ 种淡水/海水鱼类与虾蟹鱿扇贝解剖建模、程序化鳞片法线贴图与 GPU 顶点游动骨骼（`fish-swim-r6`） |

### D. 九大钓场世界与生态环境
| 模块 | 职责说明 |
|---|---|
| `spots_slimshi.js` ~ `spots4_slimshi.js` | 九大钓点地形与建筑搭建（野沟、水库、山庄、深水巨物塘、深水港远洋、高山溪流、冰湖、礁石海岸、邻居鱼塘） |
| `water_slimshi.js` / `sky_slimshi.js` / `weather2_slimshi.js` | 平面反射湖水、Gerstner 远洋涌浪、大气散射日夜循环与风雨雪天气粒子 |
| `boat_slimshi.js` / `nature_slimshi.js` / `life2_slimshi.js` | 海钓游艇浮力与三档防晕阻尼、植被风摆实例化渲染、水鸟昆虫生态 |

### E. 界面、过秤、厨房料理与云端社交
| 模块 | 职责说明 |
|---|---|
| `content_slimshi.js` / `profile_slimshi.js` | 鱼种/装备/任务静态配置表、玩家存档结构、咬口概率模型与云存档导入导出接口 |
| `ui_slimshi.js` / `rail_slimshi.js` / `fighthud_slimshi.js` / `sonar_slimshi.js` | 开场首屏、手绘水墨选图、右侧工具栏、搏鱼张力表与海钓/冰钓声呐仪 |
| `reveal_slimshi.js` / `aquarium_slimshi.js` / `photo_slimshi.js` | Opus 标准秤 3D 垂挂过秤特写、家庭生态水族箱、景深拍照模式 |
| `cook*_slimshi.js` / `recipes*_slimshi.js` / `recipekit_slimshi.js` | 13+ 道交互式 3D 鲜鱼料理厨房（刮鳞、改刀、下锅、颠勺、淋油、装盘与穿模检测） |
| `audio_slimshi.js` / `seasound_slimshi.js` / `music_slimshi.js` | 纯 WebAudio 实时物理合成音效（风切/水切声、金属棘轮卸力声、水花与环境动态配乐） |
| `social_slimshi.js` | 开场与游戏内「账号+密码」登录注册、跨设备全量云存档自动同步、鱼王榜与串门偷鱼/请客系统 |

---

## 3. 协作与维护规范（Code Hygiene Rules）

1. **文件命名约定**：所有项目业务文件与目录统一以 `_slimshi` 结尾（仅仓库标准入口文件 `README.md`、`index.html`、`vercel.json`、`api/index.py`、`.gitignore` 例外）。
2. **模块纯净性**：每次修改任何 `.js` 文件后，必须执行 `python3 tools_slimshi/check_imports_slimshi.py`，确保静态导入与导出符号 `problems: 0`。
3. **显存纪律**：
   - 共享缓存的几何体/贴图必须设 `userData.shared = true`；
   - 临时加入场景的实体（如咬钩鱼、跟饵鱼、飞溅泡沫）移除时必须调用 `disposeTree(group)`；
   - 严禁在每帧 `update()` 内 `new THREE.BufferGeometry()`、`new THREE.Material()` 或全场景 `.traverse()`。
4. **数据安全**：严禁提交 `server_slimshi/data_slimshi/` 下的本地测试数据库文件或任何密钥环境变量。
