# 《Fida 钓场》AI 生图素材清单（Batch 1 已验收集成 + Batch 2 GPT 专属优化 Prompt）

## Batch 1 验收与预处理总结（9 张全部通过并完成无缝化 + 2的幂次压缩入库！）

你用 GPT 生成的第一批 9 张图整体质量非常高，我已经逐张完成视觉与像素级检查，并用脚本从 `27.5 MB` 无损视觉压缩至 **`3.9 MB`（2 的幂次分辨率 + 数学环面无缝平铺处理）**，放入 `assets_slimshi/custom_slimshi/`：

| 原图 | 质量评估 | 我已做的引擎级后处理与挂载用途 |
|---|---|---|
| `carbon_3k_twill_slimshi.png` | **9.5/10 极佳** | `1024×1024` 环面余弦无缝消缝 -> **已挂载至 `rod_slimshi.js` 全系碳素鱼竿竿胚清漆层** |
| `cork_grip_slimshi.png` | **9.5/10 极佳** | `1024×1024` 无缝消缝 -> **已挂载至路亚/飞蝇竿天然软木握把** |
| `braid_pe8_normal_slimshi.png` | **9.0/10 优秀** | `512×512` 无缝消缝；银灰中性色调非常适合直接乘以五色 PE 线颜色 -> **用于渔轮线杯动态排线层** |
| `wet_moss_rock_slimshi.png` | **8.8/10 优秀** | `1024×1024` 环面无缝消缝 -> **用于溪流/水库/矶钓岸边湿青苔礁石** |
| `weathered_dock_wood_slimshi.png` | **8.5/10 良好** | 原图左右两侧各带一排铜铆钉，我专门在 `x=0` 边界合成了 3px 栈桥木板拼缝，使左右铆钉正好变成真实的龙骨双排钉 -> **用于钓台与渔港栈桥木板** |
| `plate_qinghua_slimshi.png` | **9.2/10 惊艳** | 实测瓷盘外径恰好内切 `0..1023`（`uv 半径 = 0.4995`），中心留白干净、莲纹海浪边极精致 -> **用于厨房清蒸/红烧大鱼圆盘** |
| `title_hero_slimshi.png` | **9.5/10 电影级** | `1600×900` 晨雾水库第一人称氛围极佳 -> **主界面与水库预览可用** |
| `spot_harbor_slimshi.png` | **9.5/10 电影级** | `1280×720` 远洋游艇钓椅、金鼓轮与海鸟饵球沸腾 -> **已挂载至选图界面「深水港/远洋」明信片预览** |
| `spot_stream_slimshi.png` | **9.5/10 电影级** | `1280×720` 秋林白桦红枫清澈卵石溪流 -> **已挂载至选图界面「高山溪流」明信片预览** |

---

## Batch 2 补充与针对 GPT-Image 专门调优的 Prompt（可选，生成后打包发我即可）

> **为什么专门针对 GPT 优化了下面的写法？**
> 1. GPT-Image 不识别 Midjourney 的 `--tile` 参数（第一批里木板左右出现对称铆钉、青花瓷四角留黑就是这个原因）；改用自然语言明确要求 **“edge-to-edge full-bleed flat material scan, continuous unbroken pattern across all four edges, zero borders, zero vignette”** 效果会好得多！
> 2. 选图界面共有 **9 个钓点**，第一批已经有了 `harbor` 和 `stream` 两张绝美明信片，下面补齐其余 **7 个钓点的 `16:9` 明信片** + **3 张高价值近景材质贴图**（拟饵全息激光鱼鳞、湿润银鳞微距、刺身竹帘）。

### A. 补齐选图界面的其余 7 张钓点横版插画（比例均为横图 `16:9` / `1536×1024`）

1. **`spot_ditch_slimshi.png`**（野沟渠：江南乡间青草芦苇小河沟，鲫鱼新手村）
   > `Wide 16:9 photorealistic first-person view of a nostalgic rural Chinese countryside irrigation canal in late spring morning, lush green duckweed and swaying reeds along muddy grassy banks, calm olive-green water reflecting willow branches, an old stone footbridge in the soft misty distance, warm natural sunlight, Unreal Engine 5 environment photography, no people, no text, no border`

2. **`spot_reservoir_slimshi.png`**（野水库：晨雾群山大水库、荷叶与木钓台）
   > `Wide 16:9 photorealistic view of a vast misty mountain reservoir in China at calm dawn, patches of green lotus leaves floating near a rustic wooden fishing platform in the foreground, glassy emerald-green deep water reflecting pine-covered hills and golden morning mist, serene AAA game environment art, no people, no text, no border`

3. **`spot_villa_slimshi.png`**（山庄精品塘：中式白墙黛瓦庭院锦鲤大物塘、红灯笼倒影）
   > `Wide 16:9 photorealistic view of an upscale traditional Jiangnan Chinese courtyard fishing pond at dusk, whitewashed walls and dark grey clay roof tiles, warm glowing red lanterns reflecting on tranquil dark jade water, weeping willows, carved stone balustrade and wooden pavilion by the water edge, cinematic lighting, no people, no text, no border`

4. **`spot_surge_slimshi.png`**（巨物黑坑/深水大物塘：深邃墨绿水面、重型炮台架与大鱼暗涌漩涡）
   > `Wide 16:9 photorealistic dramatic view of a deep trophy-fish stocked pond surrounded by steep wooded banks under moody afternoon clouds, dark emerald-black deep water with a subtle heavy swirl ripple on the surface hinting at a 50kg monster fish below, weathered timber bank deck, cinematic tension, Unreal Engine 5 photorealism, no people, no text, no border`

5. **`spot_coast_slimshi.png`**（礁石海岸路亚：黑潮拍打玄武岩海岬、白色浪花泡沫带）
   > `Wide 16:9 photorealistic coastal rock-fishing view from wet dark basalt sea cliffs looking over turquoise-and-cobalt ocean swells crashing against submerged reefs, lacy white seafoam trails on the water, dramatic coastal cliffs and golden late-afternoon sunbeams breaking through sea mist, AAA game environment art, no people, no text, no border`

6. **`spot_ice_slimshi.png`**（冰封北国湖：厚蓝冰面、冰镩圆冰洞、远处雪松木屋炊烟）
   > `Wide 16:9 photorealistic winter ice-fishing scene on a vast frozen alpine lake, thick translucent sapphire-blue lake ice dusted with fresh powder snow, a cleanly drilled round ice fishing hole in the foreground with dark water gleaming inside, snow-laden pine forest and a warm lit log cabin on the distant shore under crisp pale winter sunlight, no people, no text, no border`

7. **`spot_neighbor_slimshi.png`**（邻居私家鱼塘：月夜竹篱笆小院鱼塘，神秘偷鱼氛围）
   > `Wide 16:9 photorealistic moonlit night view of a secluded private backyard fish pond behind a woven bamboo fence, silver moonlight shimmering on ripples from fat fish swimming just beneath the surface, a dim warm porch lantern glowing on a small cottage in the background, atmospheric stealthy nighttime mood, no people, no text, no border`

---

### B. 3 张近景微距材质贴图（比例均为方图 `1:1` / `1024×1024`）

8. **`lure_holo_scale_slimshi.png`**（日式路亚米诺 / 铁板拟饵激光全息棱镜鱼鳞贴图）
   > `Square 1:1 edge-to-edge full-bleed flat orthographic macro material scan of Japanese fishing lure holographic laser prism foil stamped with a fine diamond baitfish scale pattern, subtle silver-blue-violet rainbow iridescence over metallic mirror chrome, uniform flat studio lighting, continuous unbroken pattern right to all four edges, no border, no frame, no vignette, no object curvature`

9. **`bamboo_mat_slimshi.png`**（厨房刺身与日式烤鱼摆盘青竹编织卷帘贴图）
   > `Square 1:1 edge-to-edge full-bleed flat top-down orthographic scan of a clean Japanese sushi plating mat made of narrow parallel pale-green natural bamboo slats bound vertically with fine cream cotton twine, crisp organic bamboo fiber grain, even shadowless studio lighting, continuous pattern to all four edges, no border, no background`

10. **`slate_platter_slimshi.png`**（厨房高端铁板/黑石板摆盘肌理贴图）
    > `Square 1:1 edge-to-edge full-bleed flat top-down orthographic PBR albedo scan of natural cleft black slate stone serving platter surface, subtle matte charcoal mineral layering and faint oil sheen, uniform diffused lighting, fills entire square frame with zero border and zero vignette`
