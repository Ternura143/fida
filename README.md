# Fida 钓场 (Fida Waters)

第一人称写实 3D 浏览器钓鱼与料理游戏。基于本地内置的 **Three.js r160** 与原生 **ES Modules** 构建，**零打包构建步骤**（修改源码刷新即生效），同时内置 Python Serverless 云端账号、全量云存档同步、全服鱼王榜与好友鱼塘社交系统。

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
├── fonts_slimshi/            # 书法与衬线中文字体子集
├── vendor_slimshi/           # 本地内置 Three.js r160 引擎与后处理扩展
├── labs_slimshi/             # 独立 3D 模型微距检视实验室（鱼体 / 拟饵 / 渔轮 / 线组 / 厨房穿模检视）
├── tools_slimshi/            # 本地开发服、静态依赖检查、Playwright 自动化回归探针与发布打包工具
├── release_slimshi/          # 公开脱敏 Web 包与 Steam / Electron 桌面端构建套件
└── docs_slimshi/             # 架构说明、交接手册、Vercel 部署指南与生图 Prompt 清单
```

---

## 快速开始（本地开发与试玩）

```bash
# 1. 启动本地开发与社交服务器（支持热刷新 + 本地 SQLite 账号/云存档）
python3 tools_slimshi/serve_slimshi.py 8812 127.0.0.1 --social

# 2. 每次修改 JS 模块后运行静态导入与语法自检（必须输出 problems: 0）
python3 tools_slimshi/check_imports_slimshi.py
```

- **玩家模式**：`http://127.0.0.1:8812/`（开场首屏可直接注册/登录账号，自动同步云端进度）
- **开发者模式**：`http://127.0.0.1:8812/?dev=1`（与玩家模式共享同一登录账号，全钓场/全装备解锁，按 `F2` 打开调试面板）
- **3D 资产微距实验室**：如 `http://127.0.0.1:8812/labs_slimshi/fishlab_slimshi.html`、`tacklelab_slimshi.html`、`reellab_slimshi.html`

---

## 公网部署（Vercel 一键上线）

1. 在 [Vercel](https://vercel.com/new) 导入本仓库，**Framework Preset** 选 **`Other`**（Build Command 与 Output Directory 保持留空），点击 **Deploy**。
2. 在 Vercel 项目顶部 **Storage** 一键创建并关联 **Blob**（Vercel 原生免注册）或 **Neon Postgres**，点击 **Redeploy** 即可开启跨重启永久保存的账号、云存档与全服排行榜。

---

## 维护者与接手文档索引

- **架构与模块分层导航**：[`docs_slimshi/ARCHITECTURE_slimshi.md`](./docs_slimshi/ARCHITECTURE_slimshi.md)
- **项目交接与工程规范**：[`docs_slimshi/HANDOVER_slimshi.md`](./docs_slimshi/HANDOVER_slimshi.md)
- **核心玩法与数值设计**：[`docs_slimshi/GAME_DESIGN_slimshi.md`](./docs_slimshi/GAME_DESIGN_slimshi.md)
- **Vercel 云存储配置详解**：[`docs_slimshi/DEPLOY_VERCEL_slimshi.md`](./docs_slimshi/DEPLOY_VERCEL_slimshi.md)
- **AI 生图贴图规范与 Prompt**：[`docs_slimshi/ASSET_PROMPTS_slimshi.md`](./docs_slimshi/ASSET_PROMPTS_slimshi.md)
