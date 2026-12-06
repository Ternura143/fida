# 上架 Steam：一步一步

> 2026-12-06 写。✅ = 今天在 Steamworks 官方文档上核对过；⚠️ = 行业常识，今天没核对，动手前再看一遍官方页面。
> 这里只做准备，**不上传、不注册、不付款**：这些步骤都要你本人来做。

## 0. 动手之前（任何一项没完成都别付 100 美元）

- 公司书面授权：游戏是在公司机器、公司时间上做的，内容来自内部群聊。没有书面同意，就不能以个人名义上架或收钱。
- 批准公开名：`release_slimshi/public_names_slimshi.json`（游戏名、四家饭馆名、等级名）。游戏名要先查商标（中国商标网、WIPO Global Brand Database、Steam 站内搜索）。
- 贴图来源：`assets_slimshi/tex/` 已核对，全部由 `tools_slimshi/gen_textures_slimshi.py` 程序生成，属于我们自己的作品（打包报告里 `texture_unknown_origin` 为空）。

## 1. 注册 Steamworks 合作伙伴（✅ steamgames.com/steamdirect）

1. 用一个专门的 Steam 账号登录 partner.steamgames.com，选择以**个人**还是**公司**身份签约（以后改很麻烦；如果公司愿意作为发行方，就用公司身份）。
2. 签电子协议，然后填：
   - **身份**：身份验证 + 证件；**银行账户户名必须和证件一致**；
   - **银行**：路由号/SWIFT、账号、银行地址（公司要用对公账户）；
   - **税务问卷**：决定预扣税率。中国个人/公司一般填 W-8BEN / W-8BEN-E（⚠️ 中美税收协定的具体税率以问卷结果为准）。
3. 审核 15–30 天（✅）。
4. 付 **100 美元** Steam Direct 费用，不退；产品的调整后总收入达到 **1,000 美元**后，在之后的付款中返还（✅）。
5. 付款后要等 **21 天**才能发布（✅，对头几款产品适用）。

## 2. 建应用、建 depot

1. Steamworks 后台 → 创建新应用，得到 **AppID**。
2. App Admin → SteamPipe → Depots：建两个 depot，Windows x64 和 Linux x64，得到两个 **DepotID**。（只想先上 Windows 也行：删掉 Linux 那行。）
3. 把 `steampipe_slimshi/` 三个 vdf 里的 `1000000`（AppID）、`1000001`（Windows）、`1000002`（Linux）换成真实编号。
4. Installation → General：启动项
   - Windows：`Qingxi Angler.exe`
   - Linux：`Qingxi Angler`（可执行文件；⚠️ 名字里的空格在启动项里通常没问题，测一下）。
   公开名改了，这两个名字也会变：先跑 `ls /root/.cache/fida_release_cache_slimshi/desktop_build_slimshi/dist/`。

## 3. 构建与上传

```sh
# 打桌面版（本机已测 Linux 版能启动；Windows 版是在 Linux 上交叉打包的，还没在 Windows 上跑过）
sh release_slimshi/desktop_slimshi/build_desktop_slimshi.sh

# 先试跑：vdf 里 "Preview" "1" 只核对文件清单，不上传
steamcmd +login <构建账号> +run_app_build "<绝对路径>/release_slimshi/steam_slimshi/steampipe_slimshi/app_build_slimshi.vdf" +quit
```

- 构建账号：建议单独建一个只有“编辑应用元数据 + 发布到 Steam”权限的账号，开 Steam Guard（⚠️ 第一次登录 steamcmd 要输验证码）。
- `SetLive` 留空：上传后在后台把构建设到一个 beta 分支（比如 `testing`），自己装一遍试玩，没问题再设到 default。
- Steam 成就：Stats & Achievements 里按 `achievements_slimshi.csv` 建 20 个成就，**API 名必须和 csv 第一列完全一致**；每个成就要两张 256×256 图标（已解锁 / 未解锁，⚠️ 尺寸以后台提示为准）。成就要生效还得在打包好的 app 里 `npm install steamworks.js`（见 `../desktop_slimshi/steam_slimshi.js` 顶部说明）。没装它游戏照样能玩，只是不上报成就。

## 4. 商店页

素材已生成草稿，在 `store_assets_slimshi/`（`make_capsules_slimshi.py` 和 `store_shots_slimshi.py` 可重做）：

| 素材 | 尺寸（✅ 官方文档） | 规则（✅） | 草稿 |
|---|---|---|---|
| Header capsule | 920×430 | 除游戏名外不能有文字 | ✅ |
| Small capsule | 462×174 | logo 要几乎铺满，最小尺寸下也要能认 | ✅ |
| Main capsule | 1232×706 | 同上 | ✅ |
| Vertical capsule | 748×896 | 同上 | ✅ |
| 截图 | 至少 5 张，≥1920×1080，16:9 | 只能是游戏画面 | ✅ 8 张 |
| Page background | 1438×810（可选） | 氛围图，不抢内容 | ✅ |
| Library capsule | 600×900 | 除游戏名外不能有文字 | ✅ |
| Library header | 920×430 | 同上 | ✅ |
| Library hero | 3840×1240 | **不能有任何文字**；重要内容放在中间安全区 | ✅ 无文字 |
| Library logo | 宽 1280 和/或 高 720，透明 PNG | 只有 logotype | ✅ 1280×467 |

- 截图里至少 4 张要标“适合所有年龄”，否则有些位置不显示（✅）。
- 胶囊图是草稿：字体是马善政（OFL，可商用嵌入），背景是游戏截图。正式版建议请美术重画主视觉。
- 预告片：⚠️ 不强制，但没有预告片的页面转化很差。可以用游戏的拍照模式 + 录屏做一段 30–60 秒的。
- 文案：`store_text_slimshi.md`（英文 + 中文）。

## 5. 内容问卷与年龄分级

- 后台的 Content Survey 必填（⚠️ 题目以后台为准）。本作要如实勾选的内容：钓鱼并处理/烹饪动物；**炸鱼**（用炸药炸鱼，鱼会死）；没有血腥画面、没有赌博、没有用户生成内容（离线版）。
- ⚠️ 想在德国等地区显示正式分级，可以在后台走 IARC 问卷，免费。
- 如果以后加联网的“偷鱼/炸别人鱼塘”，问卷里要改成有玩家互动。

## 6. Steam Deck

- ⚠️ Valve 会自己测，结果分为“已验证 / 可玩 / 不支持 / 未知”。要拿到“已验证”，常见要求：
  - 默认分辨率 1280×800 下文字够大；
  - 全程能用手柄操作，并且屏幕上显示手柄按键图标；
  - 不需要启动器，不需要另外登录。
- 本作现在**只能用鼠标和键盘**操作，所以 Deck 上大概率是“可玩”或“不支持”。要拿“已验证”，需要先做手柄映射（Gamepad API）和 1280×800 的界面。这是游戏代码的活，不是打包的活。
- 跑在 Deck 上：用 Linux 原生版或 Windows 版走 Proton 都可以；Electron 自带 Chromium，WebGL 2 在 Deck 的 AMD GPU 上应该没问题（⚠️ 没实测）。

## 7. 时间线

| 时间点 | 事项 | 来源 |
|---|---|---|
| T−10 周左右 | 付费、提交身份税务（审核 15–30 天） | ✅ |
| 付费后 | 至少 21 天后才能发布 | ✅ |
| 商店页提审 | 想上线的日期前**至少 7 个工作日**点 “Mark as Ready for Review” | ✅ |
| Coming Soon | 发布前**至少公开两周**；越早越好，用来攒愿望单 | ✅（两周）；⚠️（越早越好是常识） |
| 构建提审 | ⚠️ 发布前几天提交构建审核（几个工作日） | ⚠️ |
| Next Fest | 只给**还没发布**的游戏；需要公开的试玩版；**一款游戏只能参加一次**；商店页必须已公开；开幕前 3 周是试玩版提审的硬截止 | ✅ |

愿望单：⚠️ 行业常识是“上线时愿望单越多，首周曝光越多”，常见目标是发售前几千到一万以上。办法：早开 Coming Soon 页、参加 Next Fest、在 B 站 / 小红书 / Reddit r/fishing 发录屏。

## 8. 定价、地区定价、退款

- 定价：建议 **8.99–14.99 美元**区间（⚠️ 参考同类独立钓鱼游戏的常识价位，不是统计数据）。首发可以打 10–20% 折扣。
- 地区定价：后台填美元价后，用 Steam 给的**推荐地区价格**一键生成（⚠️ 国区通常是美元价的 40–50%）。
- 退款（✅ store.steampowered.com/steam_refunds）：购买 **14 天内**且游玩**不到 2 小时**可退。游戏前两小时就要让人上手，并且觉得值得留下来。
- 平台分成：⚠️ 30%；单款收入超过 1,000 万美元后降到 25%，超过 5,000 万美元后降到 20%。

## 9. 发布当天

1. 构建设到 default 分支。
2. 发布按钮。
3. 第一周盯评测和崩溃：Electron 的崩溃日志在用户目录（⚠️ 路径随系统不同），可以在游戏里加一个“复制日志”按钮（游戏代码的活）。
