# Fida 钓场 (Fida Waters)

浏览器第一人称写实 3D 钓鱼与料理游戏（基于 Three.js r160，原生 ES Modules 零构建步骤，内置程序化鱼体生成、物理线组搏鱼、13+ 道中式/日式鲜鱼料理厨房、家庭水族箱与全服鱼塘社交系统）。

## 本地运行

```bash
# 启动本地开发与社交服务器（默认监听 127.0.0.1:8812）
python3 tools_slimshi/serve_slimshi.py 8812 127.0.0.1 --social
```

- 玩家模式：`http://127.0.0.1:8812/`
- 开发者模式（全解锁 + `F2` 调试面板）：`http://127.0.0.1:8812/?dev=1`

## 部署到 Vercel（含全服社交后端）

仓库根目录已内置 `vercel.json`、`api/index_slimshi.py` 与云数据库适配层 `server_slimshi/cloud_store_slimshi.py`：

1. 在 [Vercel Dashboard](https://vercel.com/new) 导入本 GitHub 仓库，Framework Preset 保持 **Other**（Build Command 与 Output Directory 均留空），直接点 **Deploy** 即可上线单机完整版。
2. 如需开启**账号登录、全服鱼王榜、好友串门看塘 / 偷鱼 / 炸塘 / 蹭饭涨亲密度**：在 Vercel 项目顶部的 **Storage** 标签页一键创建并关联 **Neon Postgres**（自动注入 `POSTGRES_URL` / `DATABASE_URL`）或 **Turso**（`TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`），重新部署一次即自动启用持久云端社交后端。

详细步骤见 [`DEPLOY_VERCEL_slimshi.md`](./DEPLOY_VERCEL_slimshi.md)。
