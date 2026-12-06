# Vercel 上线与玩家账号 / 云存档持久化指南

本仓库已内置完整的 **玩家注册登录 + 全量玩家云存档同步（金币、段位、已购鱼竿拟饵、解锁钓场、图鉴、水族箱、成就） + 全服鱼王排行榜 + 鱼塘串门偷鱼/蹭饭后端**（见 `api/index_slimshi.py`、`server_slimshi/cloud_store_slimshi.py`、`js_slimshi/social_slimshi.js`）。

---

## 一、开箱即用：玩家如何登录与同步数据？

1. 部署到 Vercel 后打开网页，右上角直接显示 **「登录 · 榜单」** 按钮（绝不会显示静态离线）。
2. 玩家点击即可用 **名字 + PIN 码** 注册或登录：
   - **注册前试玩的进度不会丢**：游客先钓了几条鱼再点注册，本地金币、鱼获与装备会自动上传绑定到新账号；
   - **跨设备自动云同步**：玩家在每次上鱼、买装备、做菜、切换页面或关闭标签页时，系统会自动把完整玩家档案（`save_push`）同步到云端账号；换手机或换电脑登录同一账号（`save_pull`）立即恢复全部金币、段位、钓具、图鉴与水族箱！
   - **多账号隔离**：同一台浏览器退出账号 A 再注册/登录账号 B，两个账号的存档严格独立，互不串档。

---

## 二、Vercel 部署与开启「永久跨重启存储」的两步操作

### 第 1 步：导入 GitHub 仓库部署（30 秒）
1. 打开 [https://vercel.com/new](https://vercel.com/new)，选择 **`Slimshilin/fida`** 点击 **Import**。
2. 构建配置保持默认（Framework 选 `Other`，Build Command 与 Output Directory 均留空），直接点 **Deploy**。
   - 此时登录与云存档功能**已经立即可用**（默认使用 Serverless 实例热存储）。

### 第 2 步：在 Vercel Pro 中一键挂载永久云存储（1 分钟，必做以防冷启动清空！）
Serverless 函数长时间无人访问休眠重启时，临时目录 `/tmp` 会被回收。为了让所有玩家的账号、云存档和排行榜**永久不丢失**，请在 Vercel 项目顶部 **Storage** 标签页任选以下一种一键绑定（代码已全部自动适配，**零代码改动**）：

- **方式 A（最省事，Vercel 原生自带，无需第三方账号）：Vercel Blob**
  1. 进入 Vercel 项目 → **Storage** → **Create Database** → 选择 **Blob**；
  2. 点击 **Connect to Project**（自动注入 `BLOB_READ_WRITE_TOKEN`）；
  3. 在 **Deployments** 点一次 **Redeploy** 即可！后端会自动将加密哈希账号库与玩家云存档持久化在你的 Vercel Blob 中。

- **方式 B（高并发关系型数据库，适合大量玩家同时在线偷鱼抢榜）：Neon Postgres（或 Turso）**
  1. 进入 Vercel 项目 → **Storage** → **Create Database** → 选择 **Neon (Serverless Postgres)**（或 **Turso**）；
  2. 点击 **Connect to Project**（自动注入 `POSTGRES_URL` / `DATABASE_URL`）；
  3. 点一次 **Redeploy** 即可！首次访问自动建齐包括 `users`、`saves`、`catches`、`pond`、`raids`、`dishes`、`kin` 在内的全部 11 张数据表。
