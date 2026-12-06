# Vercel 上线与云端社交数据库配置指南

本仓库已经为你配置好 **Vercel 零配置静态 CDN 加速 + Python Serverless 社交后端**（`vercel.json`、`api/index_slimshi.py`、`server_slimshi/cloud_store_slimshi.py`、`.vercelignore`）。

---

## 第一步：30 秒把游戏部署到 Vercel 公网

1. 打开 [https://vercel.com/new](https://vercel.com/new)（登录你的 Vercel 会员账号）。
2. 在 **Import Git Repository** 中找到你的 GitHub 仓库 **`Slimshilin/fida`**，点击 **Import**。
3. 构建设置保持默认即可（**不需要改任何一行**）：
   - **Framework Preset**：`Other`
   - **Root Directory**：`./`
   - **Build Command**：留空
   - **Output Directory**：留空
4. 点击 **Deploy**！
   - `.vercelignore` 已自动排除了 40MB 的 Steam 商店素材和本地测试工具，只上传核心网页与 3D 资产，十来秒即可部署完成。
   - `vercel.json` 已为 `assets_slimshi/`、`vendor_slimshi/`、`fonts_slimshi/` 配置了全球边缘 CDN 缓存，玩家二次进入秒开；同时 `js_slimshi/` 与 `index.html` 保持实时校验，以后每次 `git push` 到 `main` 分支都会**自动触发公网热更新**。

> **说明**：如果此时你还没有绑定数据库，游戏会自动以**纯单机模式**丝滑运行（所有钓鱼、水族箱、做菜、成就存档保存在玩家浏览器 `localStorage`，绝不会因为 Serverless 冷启动丢号）。

---

## 第二步（强烈推荐）：1 分钟开启全服账号、排行榜、偷鱼与蹭饭后端

因为你有 **Vercel 会员**，完全不需要额外买 VPS 服务器，直接在 Vercel 里挂一个云数据库就能把完整的社交系统（注册登录、全服鱼王榜、周榜、好友鱼塘串门、偷鱼、炸鱼、请客吃鱼涨亲密度 Buff）全部点亮！

`server_slimshi/cloud_store_slimshi.py` 已同时原生支持 **Neon Postgres** 和 **Turso (SQLite)**，推荐直接用 Vercel 官方集成的 **Neon Postgres**：

1. 进入你在 Vercel 刚部署好的 `fida` 项目主页 → 点击顶部菜单栏的 **Storage**。
2. 点击 **Create Database** → 选择 **Neon (Serverless Postgres)**（或 **Turso**）→ 按提示创建并点击 **Connect to Project**（勾选 `Production` / `Preview`）。
   - Vercel 会自动往你的项目注入环境变量 `POSTGRES_URL` / `DATABASE_URL`（如果选 Turso 则是 `TURSO_DATABASE_URL` 和 `TURSO_AUTH_TOKEN`）。
3. 回到 **Deployments** 标签页，在最新一条记录右侧点 `⋯` → **Redeploy**。
4. 部署完成后打开你的 `https://xxx.vercel.app/`：
   - 右上角社交状态会自动从离线变成在线，点击即可**注册账号、冲全服大鱼榜、去别人的鱼塘串门偷鱼或吃菜**！
   - 所有建表语句（`users`、`sessions`、`tickets`、`catches`、`pond`、`raids`、`dishes`、`kin`、`notices`）会在第一次请求时**全自动初始化**，无需手动跑任何 SQL 迁移脚本。

---

## 第三步（可选）：绑定自定义域名与对外公开脱敏

- **绑定自己的域名**：在 Vercel 项目 **Settings → Domains** 添加你的域名（如 `fish.yourdomain.com`），按提示加一条 CNAME 解析即可自动签发 HTTPS 证书。
- **内部彩蛋说明**：当前仓库默认保留原汁原味的内部梗文案（如「Opus 标准秤」「评测」「工牌」等）。如果后续你想额外打一份完全不含内部名字的外部公开静态包，可在本地执行：
  ```bash
  python3 tools_slimshi/pack_slimshi.py release_slimshi/public_web_slimshi --public --web --webp
  ```
