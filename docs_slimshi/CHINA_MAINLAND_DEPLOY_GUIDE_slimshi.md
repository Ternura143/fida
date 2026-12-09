# Fida 中国内地免翻墙公网部署完全指南 (2026/2027)

因 Vercel 默认域名 `*.vercel.app` 的 DNS 污染与 SNI 阻断，导致内地直接访问常出现超时或白屏。通过以下三种方案，您可以快速实现中国内地三网直连，且**完全保留当前 Neon PostgreSQL 数据库中的玩家存档**。

---

## 方案对比：决策矩阵

| 方案 | 耗时 | 是否需买域名 | 是否需内地 ICP 备案 | 内地三网延迟 | 是否保留现有云端玩家存档 | 月成本 | 适用场景 |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---|
| **Option 1: 独立域名 + 边缘加速** | 5 分钟 | 是 (任意国外注册商) | **否 (免备案)** | 约 100-200ms | **是 (100% 同源数据)** | $0 (Vercel/CF 免费) | 零代码迁移，最快上线。利用 Cloudflare 边缘缓存加速 220MB 静态资源，API 实时回源 Vercel+Neon。 |
| **Option 2: 腾讯云 Lighthouse** | 15 分钟 | 否 (可用服务器 IP) | **否 (买香港/新加坡节点)** | **< 30-45ms (极速)** | **是 (也可切本地 SQLite)** | 约 ¥24-34 /月 | 追求极致顺滑，原生支持，自带 30Mbps 大带宽（单人/几十人联机够用）。 |
| **Option 3: 容器托管 (Zeabur/Sealos)** | 10 分钟 | 否 (平台送二级域名) | **否 (选香港/东京区)** | 约 60-120ms | **是** | 约 $5 /月 | GitHub 自动构建，零运维，开箱即用。 |

---

## Option 1：5分钟最快免备案（独立域名 + Vercel / Cloudflare）

这是最简单的方案。您只需要一个自定义域名。

**方法 A：Vercel 官方 China DNS**
1. 在 Namesilo / Namecheap / GoDaddy 买一个最便宜的域名（如 `.xyz`）。
2. 在 Vercel 项目设置中绑定该域名。
3. 在您的域名 DNS 解析处，将 CNAME 记录指向 `cname-china.vercel-dns.com`（针对国内优化的 Vercel 节点，或者直接 A 记录指向 `76.223.126.88`）。
4. **完成！** 所有玩家访问新域名即可。API 请求自动连通现有的 Neon 数据库，存档零丢失。

**方法 B：Cloudflare CDN 缓存加速（推荐，解决加载 220MB 资产慢的问题）**
1. 将域名托管到 Cloudflare。
2. 开启小黄云（Proxy）。
3. 部署 `deploy_china_slimshi/cloudflare_cache_worker_slimshi.js` 到 Cloudflare Workers，或者在 Cloudflare "Cache Rules" 中设置：对于 `.woff2`, `.glb`, `.png`, `.jpg` 强制 Edge 缓存 1 年。
4. 此时中国玩家访问时，220MB 的静态资源从 Cloudflare 港澳台/美西边缘节点下发，速度极快！

---

## Option 2：内地体验最丝滑（腾讯云轻量服务器 香港/新加坡节点）

想要 `< 45ms` 的极限延迟，直接买一台腾讯云轻量应用服务器（Lighthouse）香港或新加坡节点，**免备案**。
如果您有已备案域名，也可以买上海/广州节点配合 COS CDN，体验 `< 20ms`，配置同理。

**一键部署步骤：**
1. 购买 Ubuntu / Debian 系统的服务器。
2. 将 `fida` 文件夹上传到服务器（或通过 Git Clone）。
3. 运行项目提供的自动化脚本：
   ```bash
   cd /path/to/fida/deploy_china_slimshi
   chmod +x deploy_lighthouse_slimshi.sh
   ./deploy_lighthouse_slimshi.sh
   ```
4. 该脚本会自动：
   - 安装 Python 3 和环境依赖。
   - 建立 `fida-api.service` Systemd 守护进程运行 `serve_prod_slimshi.py`（支持多线程，Range Request 缓存）。
   - 安装配置 Caddy 开启全自动 Let's Encrypt HTTPS 与 zstd/gzip 压缩，并在本地反代 `:8812`。
5. **如何连原数据库？**
   在 `/etc/systemd/system/fida-api.service` 中，取消注释 `DATABASE_URL`，填入您的 Neon Postgres 链接，重启服务即可继承原存档！
   如果不配，默认回退到本地 SQLite（极致 0.1ms IO 延迟）。

---

## Option 3：免运维容器托管（Zeabur / Sealos 等）

利用代码仓库中准备好的 `deploy_china_slimshi/Dockerfile_slimshi`。

**Zeabur 部署：**
1. 登录 Zeabur，选择“香港”或“东京”集群。
2. 新建服务 -> 从 GitHub 导入 `Slimshilin/fida` 仓库。
3. Zeabur 会自动识别并使用 `Dockerfile_slimshi` 构建。
4. 在服务“变量”中，配置 `DATABASE_URL` = 您的 Neon 数据库链接。
5. 在“域名”中绑定 Zeabur 提供的免费 `*.zeabur.app`，即可实现国内直连。

**Sealos 部署：**
同理，在 Sealos 应用管理中，拉取 Github 仓库，指定 Dockerfile 路径为 `deploy_china_slimshi/Dockerfile_slimshi`，一键部署即可获得国内可用公网入口。

---

*注意：`deploy_china_slimshi` 目录下的所有文件均遵循 `_slimshi` 命名规范并已做好配置校验，可直接用于生产环境！*
