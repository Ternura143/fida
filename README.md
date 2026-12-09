# Fida 钓场 (Fida Waters)

第一人称写实 3D 浏览器钓鱼与料理游戏。基于本地内置的 **Three.js r160** 与原生 **ES Modules** 构建，**零打包构建步骤**（修改源码刷新即生效），同时内置 Python Serverless 云端账号、全量云存档同步、全服鱼王榜与好友鱼塘社交系统。

---

## 核心特性 (Core Capabilities)

- 🎣 **庞大水域与物种**：9 大特色钓点 + 3 片远洋深海场，涵盖 41 种硬核解剖学级淡海水鱼类。
- 🌊 **物理拟真钓法**：5 种真实钓法（路亚、台钓、冰钓、海钓、飞蝇），配合真实的 3D 水动力学（Kelvin 尾波、阿基米德起伏、水下悬链线）与声学（梅尔森绷线啸叫、Minnaert 水花空腔）。
- 🐕 **岸边 3D 萌宠陪伴**：6 只纯手工雕刻的 `.glb` 3D 宠物（柴犬、柯基、萨摩耶、三花、橘猫、暹罗）全程贴地陪伴，搏鱼时为你加油助威。
- 📱 **五模全局操控与折叠屏适配**：`auto / kbmouse / keyboard / mouse / touch` 5 模式全设备兼容，顶栏磨砂 HUD，完美自适应折叠屏内外屏。
- 🍳 **社交与经济闭环**：室外苏式锦鲤鱼塘与室内皇家巨缸，支持多人串门与实时端到端活鱼动作；更有 3D 夜间酒馆与互动厨房，支持现场活鱼售卖与下厨，形成完整的财富经济流。

---

## 目录结构速览

```text
fida/
├── index.html                # 游戏唯一 Web 主入口
├── vercel.json               # Vercel 全球静态 CDN 缓存与 /api Serverless 路由配置
├── api/                      # Vercel Python Serverless 入口 (api/index.py)
├── css_slimshi/              # 界面样式表 (主界面 HUD / 社交与登录 / 活饵系统)
├── js_slimshi/               # 核心前端 ES 模块（渲染管线 / 钓法物理 / 参数化鱼体 / 世界 / 厨房 / 社交）
├── server_slimshi/           # 账号鉴权、防作弊裁判、云存档与多后端存储适配 (SQLite / Neon / Blob / Turso)
├── assets_slimshi/           # 3D 扫描岩石模型、环境贴图与自定义高清 PBR 贴图
│   └── models_slimshi/       # .glb 3D 萌宠与海洋生物高精度模型
├── fonts_slimshi/            # 书法与衬线中文字体子集
│   └── unified_slimshi/      # 原子化 WOFF2 CJK 极速加载中文字体包 (零混排)
├── vendor_slimshi/           # 本地内置 Three.js r160 引擎与后处理扩展
├── labs_slimshi/             # 独立 3D 模型微距检视实验室（鱼体 / 拟饵 / 渔轮 / 线组 / 厨房穿模检视）
├── tools_slimshi/            # 本地开发服、静态依赖检查、Playwright 自动化回归探针与发布打包工具
├── release_slimshi/          # 公开脱敏 Web 包与 Steam / Electron 桌面端构建套件
├── deploy_china_slimshi/     # 中国内地免 VPN 公网直连部署包与容器化 Dockerfile
└── docs_slimshi/             # 架构说明、交接手册、Vercel 部署指南与生图 Prompt 清单
```

---

## 快速开始（本地开发与试玩）

```bash
# 1. 启动本地开发与社交服务器（支持热刷新 + 本地 SQLite 账号/云存档）
python3 tools_slimshi/serve_slimshi.py 8820 127.0.0.1 --social

# 2. 每次修改 JS 模块后运行静态导入与语法自检（必须输出 problems: 0）
python3 tools_slimshi/check_imports_slimshi.py

# 3. 提交前与发布前必过 4 支柱 Pre-Push Master QA Gate 门禁（防发热/防穿模/零卡顿）
python3 -u tools_slimshi/prepush_master_qa_slimshi.py --url http://127.0.0.1:8820/ --full
```

- **玩家模式**：`http://127.0.0.1:8820/`（开场首屏可直接注册/登录账号，自动同步云端进度）
- **开发者模式**：`http://127.0.0.1:8820/?dev=1`（与玩家模式共享同一登录账号，全钓场/全装备解锁，按 `F2` 打开调试面板）
- **3D 资产微距实验室**：如 `http://127.0.0.1:8820/labs_slimshi/fishlab_slimshi.html`、`tacklelab_slimshi.html`、`reellab_slimshi.html`

---

## 公网部署

### Vercel 全球一键部署
1. 在 [Vercel](https://vercel.com/new) 导入本仓库，**Framework Preset** 选 **`Other`**（Build Command 与 Output Directory 保持留空），点击 **Deploy**。
2. 在 Vercel 项目顶部 **Storage** 一键创建并关联 **Blob**（Vercel 原生免注册）或 **Neon Postgres**，点击 **Redeploy** 即可开启跨重启永久保存的账号、云存档与全服排行榜。

### 中国内地免 VPN 公网直连部署（3 套现成方案）
由于 Vercel 在中国内地访问不稳定，项目专门提供了免备案、低延迟的公网直连部署包：
请参考 [`docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md`](./docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md) 以及目录 `deploy_china_slimshi/` 了解如何 5 分钟极速上线。

---

## 维护者与接手文档索引

- **最新交接与清晨收官验收**：[`docs_slimshi/AGENT_HANDOFF_TAKEOVER_slimshi.md`](./docs_slimshi/AGENT_HANDOFF_TAKEOVER_slimshi.md)
- **隔夜更新日志**：[`docs_slimshi/OVERNIGHT_CHANGELOG_slimshi.md`](./docs_slimshi/OVERNIGHT_CHANGELOG_slimshi.md)
- **中国内地部署指南**：[`docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md`](./docs_slimshi/CHINA_MAINLAND_DEPLOY_GUIDE_slimshi.md)
- **架构与模块分层导航**：[`docs_slimshi/ARCHITECTURE_slimshi.md`](./docs_slimshi/ARCHITECTURE_slimshi.md)
- **核心玩法与数值设计**：[`docs_slimshi/GAME_DESIGN_slimshi.md`](./docs_slimshi/GAME_DESIGN_slimshi.md)
- **Vercel 云存储配置详解**：[`docs_slimshi/DEPLOY_VERCEL_slimshi.md`](./docs_slimshi/DEPLOY_VERCEL_slimshi.md)
- **生图资产生产总队列**：[`docs_slimshi/ASSET_PROMPTS_MASTER_QUEUE_slimshi.md`](./docs_slimshi/ASSET_PROMPTS_MASTER_QUEUE_slimshi.md)
