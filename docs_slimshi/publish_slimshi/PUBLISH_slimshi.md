# 把《Fida 钓场》放到网上 — 傻瓜指南

> 2026-12-06。这份文档和 `share_slimshi.sh` / `share_slimshi.bat` / `status_slimshi.py` 放在同一个文件夹 `user/slimshi/publish_slimshi/`。
> ✅ = 我今天在这台机器上实测过；⚠️ = 只能你在自己电脑/账号上做，我这边打不开隧道和后台，没法替你点。

## 0. 三句话

1. **现在就想发给朋友玩** → `bash share_slimshi.sh`。2–3 分钟出一个公网链接，把窗口关了就没了。免费。
2. **想要一个固定不变的网址、谁都能玩** → Cloudflare Pages 拖文件夹上传。免费，约 20 分钟，但**没有账号和排行榜**（游戏会自动显示“离线”，单机照玩）。
3. **要账号、排行榜、钓鱼圈这些联网功能** → 一台小 VPS，¥30–60/月，跑 `serve_slimshi.py --social`。国内机房还要备案，见第 5 节。

---

## 1. 第 1 级：临时链接（一条命令）

### 要准备什么

- 这台 Linux 机器（游戏就在上面）、Python 3、`curl`、`ssh`。cloudflared 已经有了：`/root/.cache/cloudflared_slimshi/cloudflared`。
- 隧道这一步**必须你自己在终端里跑**——我的工具环境不允许我开对外隧道。你跑就是普通的联网程序，没这个限制。

### 一条命令

```bash
cd /data/QC/Vendor/Surge/surge-20261112-dataqc/user/slimshi/publish_slimshi
bash share_slimshi.sh
```

它会依次做四件事，屏幕上每一步都有提示：

1. **打包**：用 `pack_slimshi.py`（保留现在的真实名字，WebP 压图，不打 zip）→ `~/.cache/fida_publish_slimshi/build_slimshi/`。✅ 实测 2 分 28 秒，699 个文件、81.7 MB，最大单文件 2.7 MB。
2. **起本地服务**：自动挑一个空端口（8820–8859 或 8900–8939，跳过 8810/8812/8770 这些别人的），用 `release_slimshi/serve_build_slimshi.py`，跟 Cloudflare Pages 的行为一致（MIME 对、`/api/` 返回 404，游戏自己会判定为离线）。✅
3. **开隧道**，按顺序三家：
   - `cloudflared tunnel --url http://127.0.0.1:PORT` → 链接形如 `https://xxxx-xxxx-xxxx.trycloudflare.com`；
   - 遇到 **429 限流** → 等 30s、90s、120s 重试 4 次，还不行就换下一家；
   - 换 `ssh -R 80:localhost:PORT nokey@localhost.run` → 形如 `https://xxxx.lhr.life`；
   - 再换 `ssh -p 443 -R0:localhost:PORT a.pinggy.io` → 形如 `https://xxxx.a.free.pinggy.link`。
4. **打印链接**，大白框，长这样：

```
┌───────────────────────────────────────┐
│    公网链接：  https://xxx.trycloudflare.com    │
└───────────────────────────────────────┘
```

然后它就**守着**：每 15 秒查一次，本地服务掉了拉起来，隧道掉了重开一条（⚠️ 链接会变，重开后会重新打一遍大白框）。`Ctrl+C` 退出并清理。

### 常用参数

| 命令 | 作用 |
|---|---|
| `bash share_slimshi.sh --bg` | 放后台跑，打印完链接命令行就还给你（日志 `~/.cache/fida_publish_slimshi/share_slimshi.log`） |
| `bash share_slimshi.sh --no-pack` | 不重新打包，直接起上次的构建，秒开 |
| `bash share_slimshi.sh --port 8831` | 指定本地端口 |
| `bash share_slimshi.sh --status` | 一行状态：链接、端口、三个进程在不在 |
| `bash share_slimshi.sh --stop` | **只**停它自己起的进程（PID 文件里记着，停之前核对 `/proc/PID/cmdline` 对得上才杀，绝不 `pkill`） |

### 验证过什么、没验证什么

- ✅ 打包 + 起服务 + 本地自检（index 200、`main_slimshi.js` 200）全流程跑通。
- ✅ 无头 Chromium 打开这个构建：`window.__fida` 有 20 个键、WebGL2 可用、**页面错误 0**；唯一的控制台错误是 `GET /api/ping → 404`，那是静态托管的正常现象（游戏据此进入离线模式）。
- ✅ `--stop` 之后 8820 端口关闭、PID 文件清空、:8812 和 :8770 不受影响。
- ✅ 用假隧道测了三种情况：cloudflared 429 三次后自动降级到 localhost.run 并打出链接；cloudflared 直接失败 + localhost.run 拒绝 → 落到 pinggy；三家全失败 → 打印“本地还在跑”和下一步建议。
- ⚠️ **真的连上 trycloudflare / localhost.run / pinggy 只能在你的终端里发生**，我这边出站隧道被权限层挡着（这台机器连 `announce-utility-mod-retro.trycloudflare.com` 都是 000）。

### 链接的脾气

- 机器睡眠、换 WiFi、断网 → 隧道断，脚本 45 秒内换一条新链接（**网址会变**）。
- 免费的 quick tunnel 没有可用性承诺，Cloudflare 随时可能限流。想一直有，走第 2 级。
- 测试用的旁路：`FIDA_SKIP_TUNNEL=1 bash share_slimshi.sh` 只打包 + 本地跑，不开隧道。

### Windows

`share_slimshi.bat`（双击或命令行）调用 `share_helper_slimshi.ps1`，逻辑一样：需要 Python 3，`ssh.exe` 是 Win10/11 自带，cloudflared.exe 第一次自动下到 `%LOCALAPPDATA%\fida_publish_slimshi\`。⚠️ 这台机器上没有 PowerShell，**.bat/.ps1 我没法实跑**，语法和流程是照 bash 版一一对应的；第一次跑如果报错，把窗口里的红字发我。

### 一查就知道好不好

```bash
python3 status_slimshi.py                    # 用上次的链接查
python3 status_slimshi.py https://xxx.lhr.life   # 查别人发你的链接
python3 status_slimshi.py --local            # 只查构建和本地服务
```

输出一行，直接粘回来给我：

```
FIDA OK  | build 699 files 82 MB pack-problems 0 | local 8820 open | public https://xxx.lhr.life page 200 js 200 three 200 api 404 offline title "Fida 钓场" | server up tunnel up
```

`page 200 js 200 three 200` 说明三个关键文件都能拿到；`api 200 online` 说明后面接着的第 3 级服务器活着；`api 404 offline` 是静态托管的正常值。

---

## 2. 第 2 级：永久免费托管（静态）

### 2.1 Cloudflare Pages（推荐）

**先打一个“网页版”包**（多了 PWA、离线缓存、`_headers` 缓存规则；比不带的包小 10 MB，因为字体做了子集）：

```bash
cd /data/QC/Vendor/Surge/surge-20261112-dataqc/user/slimshi/fida_fishing_game_slimshi
python3 tools_slimshi/pack_slimshi.py ~/fida_pages_slimshi --web --webp --no-zip
```

✅ 实测：**515 个文件、71.0 MB，最大单文件 2.4 MB**，带 `_headers` / `netlify.toml` / `vercel.json` / `manifest_slimshi.webmanifest`；用带 CSP 的本地服务器跑起来同样页面错误 0、`__fida` 正常（CSP 是 `default-src 'self'`，没有外链，能过）。

**然后在浏览器里点（⚠️ 要你的账号，我没法代点）：**

1. 打开 <https://dash.cloudflare.com/>，登录（没有账号就用邮箱注册，免费）。
2. 左边栏 **Workers & Pages** → 右上角 **Create**（或 “Create an application”）。
3. 选 **Pages** 页签 → **Upload assets**（直接上传，不要选 Git）。
4. 项目名填 `fida-angler`（这会是网址的一部分：`fida-angler.pages.dev`，可以改）。
5. **把文件夹拖进去**：拖的是 `~/fida_pages_slimshi/fida_slimshi` **这一层文件夹本身**（里面直接是 `index.html`），不要拖外层，也不要拖 zip。
6. 点 **Deploy site**，等 1–2 分钟 → 拿到 `https://fida-angler.pages.dev`。
7. 打开这个网址，**等 30–60 秒**（第一次要拉约 50 MB），看到标题画面就成功。

**以后更新**：同一个项目 → **Create deployment** → 再拖一次新文件夹。网址不变。

**想要自己的域名**：项目 → **Custom domains** → **Set up a custom domain** → 填你的域名（域名可以也在 Cloudflare 免费注册/托管，也可以别处买来改 NS）。Cloudflare 免费给证书。

**免费额度的硬限制**：每个站 20,000 个文件、单文件 ≤ 25 MiB、每月 500 次部署、请求和流量不限。我们 515 个文件 / 2.4 MB，离得很远。

⚠️ 这个包用的是**现在的真实名字**（你已认可）。如果要给完全不认识的人公开（不是朋友），建议换成审核过的公开版：`--public --web --webp`，名字表在 `release_slimshi/public_names_slimshi.json`。

### 2.2 itch.io（想要“下载/付费/页面好看”时）

- **包**：`python3 tools_slimshi/pack_slimshi.py OUT --web --webp`（不带 `--no-zip`）。会多出一个 `fida_web_<时间>_slimshi.zip`，`index.html` 在 zip 根目录，正好是 itch 要的结构。
- **点**：<https://itch.io/> → 右上头像 → **Dashboard** → **Create new project** → Kind of project 选 **HTML** → 上传那个 zip → 勾 **This file will be played in the browser** → Embed options 里把 viewport 设成 `1280 x 720`、勾 **Fullscreen button**、**Mobile friendly** → Visibility 选 **Draft** 先自己看，满意再改 **Public** → **Save**。
- **收费**：Pricing 里勾 “$0 or donate”（随意付）。中国大陆卖**付费**游戏要版号，见第 5 节。
- ⚠️ itch 的 HTML5 上传限制（常见说法 ≤ 1,000 个文件、解压后 ≤ 500 MB）我没核实到官方页面；我们 515 个文件 / 71 MB，按常识没超。

### 2.3 静态托管会失去什么

| 功能 | 静态托管（Pages / itch / Netlify） | 带 `--social` 的服务器 |
|---|---|---|
| 单机钓鱼、六个钓法、存档 | ✅ 正常（存在浏览器 localStorage，换设备就没了） | ✅ 一样 |
| 账号、登录 | ❌ 按钮点不动/报“连不上服务器” | ✅ |
| 排行榜、钓鱼圈、池塘、投喂 | ❌ | ✅ |
| 社交角标 | 显示 **离线**（`/api/ping` 404，游戏自己切离线，控制台不会刷错误） | 显示在线 |

游戏对“没有后端”是有准备的：`social_slimshi.js` 里 ping 一次 404 就 `answered=true`，不再重试、不报错。✅ 实测。

---

## 3. 第 3 级：一台小 VPS（要账号/社交）

### 3.1 打服务器版包

```bash
cd /data/QC/Vendor/Surge/surge-20261112-dataqc/user/slimshi/fida_fishing_game_slimshi
python3 tools_slimshi/pack_slimshi.py ~/fida_vps_slimshi --with-server --webp --no-zip
```

✅ 实测：704 个文件、81.7 MB，包里多出 `fida_slimshi/server_slimshi/`（代码，**不含数据**）和 `fida_slimshi/tools_slimshi/`。

### 3.2 传上去、跑起来

```bash
# 在你电脑上
rsync -av --delete ~/fida_vps_slimshi/fida_slimshi/ root@你的服务器:/srv/fida_slimshi/

# 在服务器上
cd /srv/fida_slimshi
python3 tools_slimshi/serve_slimshi.py 8812 0.0.0.0 --social
```

- 服务器只用 Python 3 标准库 + sqlite，不用 pip 装东西。
- 数据在 `server_slimshi/data_slimshi/social_slimshi.db`（第一次启动自动建；✅ 实测 `/api/ping` 返回 `{"ok":true,"api":1,"user":null}`，三个 db 文件都在）。
- 想换数据目录：`--data /var/lib/fida`。

**开机自启（systemd）**，`/etc/systemd/system/fida.service`：

```ini
[Unit]
Description=Fida Angler
After=network.target

[Service]
WorkingDirectory=/srv/fida_slimshi
ExecStart=/usr/bin/python3 tools_slimshi/serve_slimshi.py 8812 127.0.0.1 --social
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now fida
```

**HTTPS**：别把 8812 直接裸露在公网上。前面放 Caddy 最省事，`/etc/caddy/Caddyfile`：

```
fida.example.com {
    reverse_proxy 127.0.0.1:8812
}
```

Caddy 自动申请证书。防火墙只开 22 / 80 / 443：

```bash
sudo ufw allow 22 && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
```

⚠️ 游戏是 `fetch('./api/...')` 同源请求，所以**必须**在同一个域名/端口下同时给页面和 API，`fida.example.com` 一锅端正好。

### 3.3 备份（重要）

数据只有一个 sqlite 文件，而且开了 WAL。**先停服务再拷**：

```bash
sudo systemctl stop fida
sudo cp -a /srv/fida_slimshi/server_slimshi/data_slimshi /root/fida_backup_$(date +%Y%m%d)
sudo systemctl start fida
```

不停机也可以：`sqlite3 social_slimshi.db ".backup '/root/backup.db'"`（要装 sqlite3 命令行）。**只拷 `.db` 不拷 `-wal` 会丢最近的数据**，所以要么停服务拷整个文件夹，要么用 `.backup`。

### 3.4 成本

- 国外小机器：Hetzner ~€4/月、DigitalOcean/Vultr $5–6/月，2 GB 内存足够（游戏是静态文件，服务器只做 API 和文件）。
- 阿里云/腾讯云轻量：新用户 ~¥99/年 起，正常 ~¥30–60/月；**大陆机房要备案**（见下）。
- 流量：一个玩家首次约 50 MB，1000 人 ≈ 50 GB。小机器通常带 1 TB 以上，够。

---

## 4. 三条路对照

| | 成本 | 多久能用 | 链接 | 账号/排行 | 适合 |
|---|---|---|---|---|---|
| 第 1 级 临时隧道 | 免费 | 3 分钟（打包 2.5 分钟） | 每次重启会变 | ❌ | 发给朋友现在试玩、录屏 |
| 第 2 级 Cloudflare Pages | 免费 | 首次 20 分钟，之后 1 分钟 | 永不变 | ❌ | 正式发给一群人、作品集 |
| 第 2 级 itch.io | 免费（可随意付） | 15 分钟 | 永不变 | ❌ | 想有个“商品页”、收打赏 |
| 第 3 级 VPS | ¥30–60/月 | 1 小时 | 永不变 + 自有域名 | ✅ | 真要有社区 |

---

## 5. 中国大陆的坑（先看再决定放哪）

- **备案**：用中国大陆机房（阿里云/腾讯云大陆区）绑域名对外提供网站，必须做 ICP 备案，需要主体资质、约 1–4 周。香港/新加坡/日本机房不需要备案，但大陆访问速度通常一般。
- **版号**：在大陆**收费**发行游戏（含内购、广告分成）需要游戏版号，个人拿不到。免费、非商业的小范围分享一般没人管，但别做成“在中国大陆公开运营的付费游戏”。
- **账号 = 个人信息**：只要让人注册，就要有隐私政策、说明收集了什么（这个游戏收用户名和密码的哈希，存在你自己的 sqlite 里）、能注销和删数据；《个人信息保护法》要求告知同意。真在大陆公开运营带账号的游戏，通常还要实名认证和防沉迷——**这条建议先问合规**，别自己猜。
- **Cloudflare 在大陆**：`*.pages.dev` 在大陆时快时慢，有的网络打不开。如果主要给大陆的人玩，最好自有域名 + 香港/新加坡机器；或者干脆先走第 1 级，让对方挂个代理。
- **itch.io 在大陆**：能访问但不稳定，支付用外币卡。
- **别把公司内网机器当公网服务器**：第 1 级只是临时给人试玩，别长期挂着。

---

## 6. 排错表

| 现象 | 原因 | 怎么办 |
|---|---|---|
| 隧道日志里 `429` / `Too Many Requests` | trycloudflare 按 IP 限流（开太频繁，或同一出口很多人用） | 脚本已经自动退避 30s→90s→120s，不行就自动换 localhost.run。手工办法：等 10–15 分钟再跑，或换手机热点换个出口 IP，或注册 Cloudflare 账号建**命名隧道**（要域名，但链接固定） |
| 用着用着链接打不开了 | 电脑睡眠/合盖、换 WiFi、隧道被回收 | 脚本会重开一条（**链接会变**），所以临时分享别用太重要的场合。要稳定就第 2/3 级。`--status` 看谁掉了 |
| `端口已被占用` / 起不来 | 8820 被别人用了 | 脚本会自动跳过占用端口；手填 `--port` 时换一个。永远别填 8810/8812/8770（别人的服务） |
| 页面能开，但 3D 一片黑、只有文字 | 浏览器没开硬件加速 / WebGL2 被禁 / 远程桌面里跑 | 地址栏开 `chrome://gpu` 看 “WebGL2: Hardware accelerated”；关掉 `chrome://settings/system` 里的“使用硬件加速”再开（反着试两次）；换 Edge/Firefox；远程桌面客户端常常没有 GPU，直接在本机开 |
| 页面转半天才出来，进度条像卡住 | 首次约 **50 MB**（贴图 40+ MB） | 正常，等 30–60 秒；第二次有缓存会快。手机流量注意。`--webp` 已经把图片压掉一半 |
| 控制台一条 `GET /api/ping 404` | 静态托管没有后端 | 正常，游戏会显示“离线”，单机照玩 |
| Windows 上双击 .bat 一闪就没了 | 缺 Python 或脚本报错 | 在 cmd 里跑 `share_slimshi.bat` 看红字；先确认 `python --version` 能出结果 |
| `--stop` 后端口还开着 | 那不是本脚本起的 | `ss -ltnp \| grep 端口` 看 PID，确认是不是自己的再按 PID 关；绝不 `pkill` |
| Pages 上传报“文件太大/太多” | 单文件 > 25 MiB 或 > 20,000 个文件 | 我们最大 2.4 MB、515 个文件，不会遇到；真遇到说明拖错文件夹了 |

---

## 7. English

**TL;DR** — three levels, same folder, same game build.

1. **Temporary link (free, 3 min).** `bash share_slimshi.sh` packs the game (`pack_slimshi.py`, real names, WebP, no zip), serves it on a free local port and opens a public tunnel: cloudflared quick tunnel first, with 30 s → 90 s → 120 s backoff on HTTP 429, falling back to `ssh -R 80:localhost:PORT nokey@localhost.run`, then `ssh -p 443 -R0:localhost:PORT a.pinggy.io`. It prints the URL in a big box, keeps re-checking every 15 s, restarts the tunnel when it drops (the URL changes), and `--stop` kills only the PIDs it recorded. `--bg` runs it in the background, `--no-pack` reuses the last build, `--status` prints one line.

   You must run the tunnel step yourself: this agent's environment refuses outbound tunnel commands, but the exact commands work fine from a normal terminal. Everything before the tunnel is verified here: packing (699 files / 81.7 MB, ~2.5 min), serving, `--stop` cleanup, the 429 → localhost.run → pinggy fallback chain (with mocked tunnels), and a headless boot of the served page (0 page errors, `window.__fida` present, WebGL2 up).

2. **Permanent free hosting (20 min).** `python3 tools_slimshi/pack_slimshi.py ~/fida_pages_slimshi --web --webp --no-zip` gives a 515-file / 71 MB folder with `_headers`, PWA manifest and an offline worker (verified: boots with zero page errors under its own CSP). Then in the Cloudflare dashboard: Workers & Pages → Create → Pages → Upload assets → name it → drag the `fida_slimshi` folder itself → Deploy. Free plan allows 20,000 files per site and 25 MiB per file; we are far below both. itch.io takes the `--web` zip (index at the root) as an HTML game if you want a store page. Static means **no accounts and no leaderboards** — the game detects the missing `/api/ping` and shows "offline", single player still works.

3. **Small VPS for accounts and social.** `pack_slimshi.py OUT --with-server --webp` adds `server_slimshi/` and `tools_slimshi/`; on the box run `python3 tools_slimshi/serve_slimshi.py 8812 0.0.0.0 --social` (stdlib only, sqlite in `server_slimshi/data_slimshi/`), put Caddy in front for HTTPS, back up by copying that folder **while the service is stopped**. ~$5/month.

**China:** mainland hosting needs ICP filing; selling the game in mainland China needs a 版号 (game licence); running accounts means a privacy policy and, for a properly published online game, real-name verification and play-time limits — check with compliance before launching there. `*.pages.dev` is unreliable from mainland China; a Hong Kong/Singapore VPS or an own domain is a safer bet.

**First three things to do:** run `share_slimshi.sh` once and open the printed link on your phone; if it works, decide between Pages (permanent, static) and a VPS (accounts); then paste back `python3 status_slimshi.py` output if anything looks wrong.
