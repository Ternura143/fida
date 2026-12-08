# 《Fida 钓场》3D 厨房料理、抄鱼起鱼器与临水微距 PBR 贴图总手册（v2 防串味精校版 · Pack K1 ~ Pack K6）

> ### ⚠️ 生图防串味铁律（Session Hygiene — 开刷前必读！）
> **每生成 2 个 Pack（最多 8 张图）务必新建一个全新的空白 ChatGPT 对话窗口！绝不在同一长对话里连续刷超过 2 组，彻底杜绝材质串味！**  
> *（实测同一对话超过 2 组后，模型会把前几轮的剁椒颗粒、木板接缝或盘子边缘强行串味到后续的清汤、冰沙与金属法线贴图里，新建空白窗口即可 100% 根治。）*

---

## 零、全项目 3D 贴图缺口盘点与 `v2` 三大防翻车硬性门禁

### 1. 全项目真实盘点结论（不重复造轮子，只补含金量最高的纯 3D 空白区！）
经对 `fida/assets_slimshi/custom_slimshi/` 与全部 Three.js 建模模块逐一核查：
- **已完备无需重做**：渔具中心 2D 工业棚拍单品图（`44` 张 `v2` 资产）与 2D 成品菜谱卡片（`25` 张 `dish_card_*`）均已落盘生效。
- **当前纯靠 256px 程序化噪声 / Canvas 色块顶替、换上真实微距 PBR 后画质跨代暴涨的三大 3D 空白区**（按视觉提升幅度从高到低严格排序）：
  1. **【最高优先级 · `Pack K1 ~ Pack K4`】3D 厨房熟鱼表皮、刺身/花刀切面、剁椒烤鱼酱料层与奶白鱼汤/碎冰床**（挂载于 `cook_slimshi.js`、`cookfood_slimshi.js`、`recipekit_slimshi.js`、`recipes*.js`）。
  2. **【高优先级 · `Pack K5 ~ Pack K6`】3D 近景抄网硅胶蜂窝网兜、钛金起鱼三叉杆/搭钩 CNC 金属，以及 `0.2m` 临水脚下湿润岸沿微距材质**（挂载于 `net_slimshi.js`、`gaff_slimshi.js`、`spots_slimshi.js`、`places_slimshi.js`——随着钓位前推至距水仅 `0.16m–0.32m` 且全面升级抄鱼/叉鱼特写，脚下岸沿与网兜已处于镜头极近景！）。
  3. **【可选联动复刷 · `Pack 17 ~ Pack 19`】3D 活鱼正圆瞳孔虹膜、`0.25mm` 发丝级胶原鱼鳍与光滑鸟嘌呤鳃盖**（已在文末附跳转说明，对应 `ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md` 的 `v2` 生物精校版）。

### 2. `v2` 纯 3D 表面贴图三大铁律（已在下方每个代码块中强制锁死）
1. **100% 正交俯视满画幅无缝 PBR 表面贴图（严禁画成带碗碟餐具的 2D 菜品照片！）**：
   - 这些贴图是要直接包裹到 Three.js 的 **3D 整鱼网格（`cook_slimshi.js`）**、**3D 剁椒酱堆（`pasteOn`）**、**3D 汤面圆盘（`K.liquid`）** 与 **3D 翻花鱼柳（`bloomFillet`）** 上的；一旦画面里出现任何碗边、盘沿、筷子、刀叉、透视倾斜或棚拍长条白反光，包上 3D 模型后就会穿帮变形！
   - 因此每块提示词均强制锁定：`100% flat top-down orthographic seamless 3D PBR surface texture filling the entire frame edge-to-edge, soft even delighted macro illumination, ZERO plates, ZERO bowls, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white studio glare bars, ZERO text/watermarks`。
2. **米其林级诱人中华料理色彩物理学（绝无焦黑炭块、绝无生腥血水）**：
   - 明确锁死温润诱人的真实熟食色相：清蒸鱼的**半透明羊脂白蒜瓣肉与淡琥珀豉油光泽**、江南红烧的**浓油赤酱红玛瑙冰糖挂汁（严禁烧糊发黑！）**、香煎鱼皮的**蜂蜜金黄美拉德微泡脆皮（`NEVER burnt black char!`）**、湘式双色剁椒的**宝石红椒 + 翡翠青椒 + 金银蒜蓉**、以及鲫鱼汤的**浓醇奶白骨汤悬浮金黄油花珠**。
3. **Python PIL 像素级尺寸与格式强校验**：
   - 常规颜色与法线贴图统一输出 **`RGB` 模式、`JPEG quality=92, subsampling=0`**（体积轻量、零色度抽样模糊、极速加载）；**唯独 `Pack K5` 第 1 张抄网镂空网兜强制输出纯黑底 `#000000` 无损 `PNG`**，直通引擎 `customCutoutAlphaTex` 零噪点去底！

---

## 一、6 组高含金量 3D 贴图总览（`Pack K1` ~ `Pack K6`，共 24 张）

| 优先级 | 批次包归档名 (`.zip`) | 包含的 4 张纯 3D 贴图 | 挂载的 Three.js 3D 模块与几何通道 |
| :-: | :--- | :--- | :--- |
| **#1** | `fida_3d_packK1_cooked_fish_skins_4_slimshi.zip` | 清蒸豉油鱼皮 / 红烧浓油赤酱皮 / 香煎金黄脆皮 / 烤炙微泡法线 | `cook_slimshi.js` (`uSteam / uBraise / uFried / uSear` 熟鱼表皮) |
| **#2** | `fida_3d_packK2_flesh_cuts_sashimi_squirrel_4_slimshi.zip` | 真鲷晶莹刺身肌理 / 鲑鳟橙白雪花纹 / 松鼠糖醋金酥面 / 熟鱼蒜瓣白肉切面 | `cookfood_slimshi.js` (`sectionCap / bloomFillet` 3D 鱼肉切面与花刀) |
| **#3** | `fida_3d_packK3_toppings_duojiao_kaoyu_4_slimshi.zip` | 双色剁椒金银蒜 / 剁椒颗粒立体法线 / 万州烤鱼红油香辣汁 / 手工嫩豆腐微距皮 | `cookfood_slimshi.js` (`pasteOn` 3D 覆料堆)、`recipekit_slimshi.js`、`recipes2_slimshi.js` |
| **#4** | `fida_3d_packK4_broths_sauces_crushed_ice_4_slimshi.zip` | 浓醇奶白鲫鱼汤油花 / 清亮琥珀蒸鱼豉油葱油圈 / 刺身晶莹碎冰沙 / 碎冰多面体法线 | `recipekit_slimshi.js` (`K.liquid` 3D 汤汁平面 & 冰镇刺身 3D 碎冰床) |
| **#5** | `fida_3d_packK5_landing_net_trident_3d_uv_4_slimshi.zip` | 硅胶蜂窝无结网兜镂空 (`PNG`) / 蜂窝网兜法线 / 钛金血槽三叉杆金属 UV / 宝石蓝菱形滚花法线 | `net_slimshi.js` (3D 柔性网兜)、`gaff_slimshi.js` (3D 钛金三叉戟与 316 搭钩) |
| **#6** | `fida_3d_packK6_wateredge_wet_shore_micro_4_slimshi.zip` | 临水湿润老杉木钓台板 / 老杉木纹法线 / 青石水苔护岸沿 / 溪流鹅卵石湿滩法线 | `spots_slimshi.js`、`places_slimshi.js` (`0.2m` 脚下临水前沿近景地面) |

---

## 二、一键复制 GPT 生图代码块（每次最多连刷 2 组即开新窗口！）

---

### Pack K1 · `fida_3d_packK1_cooked_fish_skins_4_slimshi.zip`
**视觉优先级：最高（#1）｜3D 熟鱼四大核心表皮与肌理 UV 贴图**  
- **3D 挂载点**：`js_slimshi/cook_slimshi.js` -> 熟化着色器 `uSteam / uBraise / uFried / uSear` 通道与 `fillet` 煎鱼柳表皮侧。
- **窗口提醒**：建议在**全新空白 ChatGPT 窗口**中发送本块（可与 `Pack K2` 同窗，刷完 `K1 + K2` 后务必新开窗口再刷 `K3`！）。

```text
Please generate the following 4 pure 3D PBR surface texture maps as RGB JPEG files (exact 1024x1024 pixels) and package them into a SINGLE zip archive named `fida_3d_packK1_cooked_fish_skins_4_slimshi.zip`.

GLOBAL 3D PBR TEXTURE & CULINARY COLOR RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT 3D SURFACE MAP ONLY: Every image MUST be a 100% flat top-down orthographic seamless 3D PBR surface texture filling the entire 1024x1024 frame edge-to-edge, 4-way tileable across U and V, soft even delighted macro illumination, ZERO 3D whole-fish silhouette, ZERO plates, ZERO bowls, ZERO chopsticks/utensils, ZERO scallions/garnishes sitting on top, ZERO background borders, ZERO perspective tilt, ZERO harsh white studio glare bars, ZERO text/logos/watermarks!
- APPETIZING MICHELIN CULINARY COLOR PHYSICS: Warm, luminous, appetizing fine-dining colors ONLY — translucent pearlescent jade-ivory steamed collagen, glossy amber-mahogany rock-sugar soy glaze, and warm honey-gold Maillard crispness. STRICTLY NEVER burnt black charcoal, NEVER grey ash, NEVER dark soot patches, NEVER torn holes!
- NORMAL MAP RULE (Item 4): Item 4 MUST be a strict tangent-space 3D normal map on a flat neutral #8080FF (RGB 128, 128, 255) base, zero albedo color, zero baked dark shadows, zero photographic lighting.
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to ensure each image is EXACTLY 1024x1024 pixels in `RGB` mode, assert `img.size == (1024, 1024)`, save each file with exact filename below at `JPEG quality=92, subsampling=0`, and bundle all 4 files into `fida_3d_packK1_cooked_fish_skins_4_slimshi.zip` in the current directory.

1. `cook_skin_steamed_jade_soy_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: delicate Cantonese steamed sea-bass and mandarin-fish skin surface, supple moist silver-pearl and pale slate-ivory steamed fish skin with subtle intact fine scale-pocket geometry through which tender translucent pearlescent jade-white cooked collagen myomere flakes softly glow, lightly dressed with a warm luminous pale-amber steamed-fish soy oil sheen and microscopic clear gelatinous moisture beads. ZERO plates, ZERO bowls, ZERO utensils, ZERO herb garnishes, ZERO background borders, ZERO perspective tilt, ZERO harsh white specular glare bars, ZERO text/watermarks.

2. `cook_skin_braised_mahogany_glaze_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: glossy caramelized Jiangnan red-braised carp skin surface, rich appetizing mahogany-amber, warm chestnut-caramel, and luminous ruby-amber rock-sugar soy reduction glaze pooling gently across subtle intact diamond fish-scale relief and gentle thermal braise skin ripples. STRICTLY ZERO black burnt spots, ZERO charcoal patches, ZERO torn skin holes, ZERO plates, ZERO bowls, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

3. `cook_skin_panseared_golden_crisp_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: Michelin-style pan-seared golden-amber Maillard crispy fish skin surface, appetizing warm honey-gold, toasted-almond amber, and clarified-butter gold crisped fish-scale pockets dotted evenly with fine golden-ivory thermal micro-blisters and delicate golden sear mottling. NEVER burnt black char! STRICTLY ZERO black scorch marks, ZERO dark soot, ZERO pans/plates/utensils, ZERO herbs/salt crystals, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

4. `cook_skin_grilled_spice_blister_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless texture filling the entire 1024x1024 frame edge-to-edge, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding fine crisped fish-skin micro-blister domes, subtle circumferential thermal shrink ripples, and delicate repeating diamond fish-scale pocket relief purely as clean RGB tangent-space surface normal vectors. ZERO plates, ZERO bowls, ZERO utensils, ZERO perspective tilt, ZERO text/watermarks.
```

---

### Pack K2 · `fida_3d_packK2_flesh_cuts_sashimi_squirrel_4_slimshi.zip`
**视觉优先级：极高（#2）｜3D 鱼肉切面、刺身肌理与松鼠花刀酥肉 UV**  
- **3D 挂载点**：`js_slimshi/cookfood_slimshi.js` -> `sectionCap()` 刀切鱼身横截面盖板、`bloomFillet()` 松鼠桂鱼/菊花鱼 3D 翻花鱼柳网格，以及 `cook_slimshi.js` 刺身/鱼柳肉质层。
- **窗口提醒**：若已连刷 `Pack K1 + Pack K2` 满 8 张图，**生成完本包后请务必关闭旧对话，新建空白 ChatGPT 窗口再刷 `Pack K3`！**

```text
Please generate the following 4 pure 3D PBR surface texture maps as RGB JPEG files (exact 1024x1024 pixels) and package them into a SINGLE zip archive named `fida_3d_packK2_flesh_cuts_sashimi_squirrel_4_slimshi.zip`.

GLOBAL 3D PBR TEXTURE & CULINARY COLOR RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT 3D SURFACE MAP ONLY: Every image MUST be a 100% flat top-down orthographic seamless 3D PBR surface texture filling the entire 1024x1024 frame edge-to-edge, 4-way tileable across U and V, soft even delighted macro illumination, ZERO cut slice silhouettes, ZERO plates, ZERO bowls, ZERO knives/chopsticks/utensils, ZERO ice/shiso garnishes, ZERO background borders, ZERO perspective tilt, ZERO harsh white studio glare bars, ZERO text/logos/watermarks!
- CLEAN APPETIZING CULINARY FLESH PHYSICS: Luminous translucent pearlescent-blush white-fish sashimi, vibrant coral-orange marbled salmonid flesh, glossy golden-ruby sweet-and-sour crispy starch crust, and snow-white cooked flaky garlic-clove myomeres. STRICTLY ZERO dark veins, ZERO raw red fluid, ZERO burnt char, ZERO cartoon outlines!
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to ensure each image is EXACTLY 1024x1024 pixels in `RGB` mode, assert `img.size == (1024, 1024)`, save each file with exact filename below at `JPEG quality=92, subsampling=0`, and bundle all 4 files into `fida_3d_packK2_flesh_cuts_sashimi_squirrel_4_slimshi.zip` in the current directory.

1. `cook_flesh_sashimi_translucent_myomere_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: fresh chilled Michelin-grade sea-bream and sea-bass white-fish sashimi loin flesh surface, luminous translucent pearl-ivory muscle blocks with a whisper of delicate rose-quartz blush toward the subtle grain transitions, cleanly separated by crisp fine parallel ivory-white collagen myocommata chevrons, silky hydrated culinary sheen. ZERO slice edges, ZERO plates, ZERO bowls, ZERO utensils, ZERO ice crystals, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

2. `cook_flesh_salmon_trout_marbled_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: fresh chilled premium salmonid and rainbow-trout sashimi loin flesh surface, vibrant appetizing coral-orange and warm tangerine muscle bands interleaved rhythmically with crisp, clean parallel snow-white intramuscular fat striations (myocommata), subtle moist satin translucency across the fine muscle fibers. ZERO slice borders, ZERO plates, ZERO bowls, ZERO utensils, ZERO lemon/garnish, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

3. `cook_fillet_squirrel_golden_sweet_sour_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: crispy golden-fried starch-dusted fish fillet surface coated in glossy translucent ruby-amber Jiangnan sweet-and-sour reduction glaze (Squirrel Mandarin Fish style), warm golden-honey crisp aerated starch micro-crust glowing beneath a luminous hawthorn-amber and tangerine-ruby glaze film with subtle warm sesame-oil sheen. NEVER burnt dark brown or black! ZERO whole-fish shape, ZERO pine nuts, ZERO plates, ZERO bowls, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

4. `cook_crosssection_cooked_white_flake_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: tender cooked snow-white flaky fish meat cross-section surface, delicately layered curved pearlescent jade-white cooked myomere petals (garlic-clove flaky white fish meat) separated by ultra-thin silky translucent cooked collagen films with gentle warm moisture sheen. STRICTLY ZERO pink/red raw myoglobin tint, ZERO dark veins, ZERO cartoon lines, ZERO plates, ZERO bowls, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.
```

---

### Pack K3 · `fida_3d_packK3_toppings_duojiao_kaoyu_4_slimshi.zip`
**视觉优先级：高（#3）｜3D 剁椒蒜蓉酱层、烤鱼红油香辣料与嫩豆腐微距贴图**  
- **3D 挂载点**：`js_slimshi/cookfood_slimshi.js` -> `pasteOn()` 铺在鱼头/鱼背上的 3D 立体剁椒蒜蓉覆料网格、`js_slimshi/recipes2_slimshi.js` 万州烤鱼红油底料面，以及 `js_slimshi/recipekit_slimshi.js` 鱼头豆腐汤的 3D 手工豆腐块。
- **窗口提醒**：**请务必新建一个全新的空白 ChatGPT 对话窗口**再发送本块！

```text
Please generate the following 4 pure 3D PBR surface texture maps as RGB JPEG files (exact 1024x1024 pixels) and package them into a SINGLE zip archive named `fida_3d_packK3_toppings_duojiao_kaoyu_4_slimshi.zip`.

GLOBAL 3D PBR TEXTURE & CULINARY COLOR RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT 3D SURFACE MAP ONLY: Every image MUST be a 100% flat top-down orthographic 4-way seamless 3D PBR surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination, ZERO fish silhouettes underneath, ZERO plates, ZERO bowls, ZERO metal baking trays, ZERO spoons/chopsticks/utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white studio glare bars, ZERO text/logos/watermarks!
- VIBRANT APPETIZING CULINARY COLORS: Glistening ruby-red and emerald-green hand-minced Hunan chilies, golden sautéed garlic granules, simmering crimson-amber chili oil with toasted white sesame, and creamy soy-ivory silken tofu. NEVER burnt black char!
- NORMAL MAP RULE (Item 2): Item 2 MUST be a strict tangent-space 3D normal map on a flat neutral #8080FF (RGB 128, 128, 255) base, zero albedo color, zero baked dark shadows, zero photographic lighting.
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to ensure each image is EXACTLY 1024x1024 pixels in `RGB` mode, assert `img.size == (1024, 1024)`, save each file with exact filename below at `JPEG quality=92, subsampling=0`, and bundle all 4 files into `fida_3d_packK3_toppings_duojiao_kaoyu_4_slimshi.zip` in the current directory.

1. `cook_paste_duojiao_redgreen_garlic_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless macro 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: authentic Hunan chopped salted chili topping surface, densely packed glistening hand-diced vibrant ruby-red chili pepper pieces (70%), crisp diced emerald-green chili pieces (15%), golden-ivory sautéed minced garlic granules (12%), tender pale-yellow chili seeds, and a few scattered glossy dark-umber fermented soy beans (douchi, 3%) coated in warm translucent amber-red chili oil. NEVER burnt black! ZERO fish head, ZERO plates, ZERO bowls, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

2. `cook_paste_duojiao_chopped_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless macro texture filling the entire 1024x1024 frame edge-to-edge, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding crisp 3D diced relief of overlapping hand-chopped chili skin fragments, fine minced garlic granules, flat disc-like chili seeds, and rounded fermented bean domes purely as clean RGB surface-normal vectors so the 3D topping mesh renders crisp diced culinary topography instead of smooth plastic. ZERO plates, ZERO bowls, ZERO utensils, ZERO perspective tilt, ZERO text/watermarks.

3. `cook_sauce_kaoyu_mala_chili_oil_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless macro 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: rich Chongqing and Wanzhou grilled-fish simmering crimson-amber mala chili-oil sauce surface, luminous deep ruby-amber infused oil densely studded with toasted white sesame seeds, crushed maroon-red Sichuan peppercorns, golden fried minced garlic bits, and finely diced savory chili-bean paste granules. NEVER burnt charcoal black! ZERO metal pan rim, ZERO whole dry chili pods sticking out in perspective, ZERO plates, ZERO bowls, ZERO utensils, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

4. `cook_tofu_silken_golden_sear_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless macro 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: artisanal tender white bean-curd tofu surface in warm creamy soy-ivory (#F5EFE2), featuring ultra-fine natural coagulated soy micro-pores, delicate hydrated whey satin sheen, and a very gentle appetizing warm golden-ivory pan-kissed tint across soft organic curd undulations. ZERO cube corners, ZERO plates, ZERO bowls, ZERO chopsticks/utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.
```

---

### Pack K4 · `fida_3d_packK4_broths_sauces_crushed_ice_4_slimshi.zip`
**视觉优先级：高（#4）｜3D 奶白鱼汤油花、琥珀蒸鱼豉油与刺身晶莹碎冰床**  
- **3D 挂载点**：`js_slimshi/recipekit_slimshi.js` -> `K.liquid` 碗/盘内 3D 液面网格（鲫鱼奶白汤、清蒸豉油底汁）与刺身拼盘 3D 碎冰沙底床（BaseColor + 多面体折射法线对）。
- **窗口提醒**：可与 `Pack K3` 在同一窗口完成；**生成完 `Pack K3 + Pack K4` 后请务必新建空白 ChatGPT 窗口再刷 `Pack K5`！**

```text
Please generate the following 4 pure 3D PBR surface texture maps as RGB JPEG files (exact 1024x1024 pixels) and package them into a SINGLE zip archive named `fida_3d_packK4_broths_sauces_crushed_ice_4_slimshi.zip`.

GLOBAL 3D PBR TEXTURE & LIQUID/CRYSTAL RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT 3D SURFACE MAP ONLY: Every image MUST be a 100% flat top-down orthographic 4-way seamless 3D PBR surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination, ZERO circular bowl/plate rims, ZERO ceramic edges, ZERO floating fish/tofu/scallion pieces, ZERO sashimi slices, ZERO spoons/chopsticks/utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white studio softbox reflection bars, ZERO text/logos/watermarks!
- APPETIZING CULINARY LIQUID & ICE OPTICS: Velvety creamy milky-ivory bone broth with floating golden oil droplets, luminous translucent honey-mahogany Cantonese soy sauce (NEVER opaque pitch-black ink!), and clean sparkling glacier-white crushed ice crystals.
- NORMAL MAP RULE (Item 4): Item 4 MUST be a strict tangent-space 3D normal map on a flat neutral #8080FF (RGB 128, 128, 255) base, zero albedo color, zero baked shadows, zero photographic lighting.
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to ensure each image is EXACTLY 1024x1024 pixels in `RGB` mode, assert `img.size == (1024, 1024)`, save each file with exact filename below at `JPEG quality=92, subsampling=0`, and bundle all 4 files into `fida_3d_packK4_broths_sauces_crushed_ice_4_slimshi.zip` in the current directory.

1. `cook_liquid_milky_carp_soup_oilbeads_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless liquid 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: rich, velvety slow-simmered crucian carp bone broth surface in warm creamy milky-ivory (#F4EFE4) with subtle silky collagen micro-emulsion clouds, naturally dotted across the surface with delicate floating translucent golden-amber culinary oil droplets and micro-beads of varied tiny circular sizes. ZERO bowl rim, ZERO circular vignette, ZERO floating scallions/tofu/herbs, ZERO spoons, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

2. `cook_liquid_amber_steamed_soy_scallion_oil_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless liquid 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: clear luminous Cantonese amber steamed-fish soy sauce surface in warm translucent honey-mahogany and rich amber-gold tones (NEVER opaque pitch-black!), graced with shimmering golden hot-scallion-oil rings and delicate golden aromatic oil droplets floating gently across the liquid plane. ZERO plate/bowl rim, ZERO solid scallion shreds, ZERO utensils, ZERO background borders, ZERO perspective tilt, ZERO harsh white glare bars, ZERO text/watermarks.

3. `cook_ice_crushed_shaved_crystal_bed_uv_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless macro 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even delighted macro illumination: clean, tightly packed fine-dining sashimi crushed and shaved ice crystal bed surface, sparkling multi-faceted translucent ice granules in crisp icy-white, frosted silver-pearl, and subtle cool pale glacier-blue internal refraction tones (#EBF3F9 to #FFFFFF). ZERO fish slices on top, ZERO shiso leaves, ZERO wooden boat or bowl rims, ZERO utensils, ZERO perspective tilt, ZERO blown-out flat white glare bars, ZERO text/watermarks.

4. `cook_ice_crushed_crystal_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless macro texture filling the entire 1024x1024 frame edge-to-edge, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding sharp multi-faceted polyhedral crushed ice crystal faces, crisp angular crystalline facets, and fine shaved-ice granular micro-relief purely as clean RGB surface-normal vectors for sparkling real-time 3D specular highlights under kitchen lighting. ZERO bowls, ZERO utensils, ZERO perspective tilt, ZERO text/watermarks.
```

---

### Pack K5 · `fida_3d_packK5_landing_net_trident_3d_uv_4_slimshi.zip`
**视觉优先级：中高（#5）｜3D 硅胶蜂窝护鱼抄网、钛金三叉起鱼器与 316 搭钩微距 PBR**  
- **3D 挂载点**：`js_slimshi/net_slimshi.js` -> 3D 柔性物理网兜网格（通过 `customCutoutAlphaTex` 将第 1 张纯黑底 `#000000` 解码为无损蜂窝半透明硅胶网，叠加第 2 张圆润硅胶筋法线）；`js_slimshi/gaff_slimshi.js` -> `createHarpoonRig()` 与 `createSeaGaff()` 的钛金+316L 金属齿柱面 UV（`1024x512`）与宝石蓝/香槟金 CNC 菱形滚花锁紧环法线（`1024x512`）。
- **特殊格式注意**：第 1 张为 **`1024x1024` 无损 `PNG`（纯 `#000000` 黑底供 `customCutoutAlphaTex` 抠图）**；第 2 张为 `1024x1024` `JPG`；第 3、4 张为柱面展开专用 **`1024x512` `JPG`**（已在下方代码块内置 Python 自动分尺寸校验）。
- **窗口提醒**：**请务必新建一个全新的空白 ChatGPT 对话窗口**再发送本块（彻底隔绝厨房食材色彩串味到精密金属与透明硅胶上）！

```text
Please generate the following 4 pure 3D PBR surface texture maps (Item 1 as exact 1024x1024 PNG on pure #000000 black; Item 2 as exact 1024x1024 RGB JPEG; Items 3 and 4 as exact 1024x512 cylindrical RGB JPEGs) and package them into a SINGLE zip archive named `fida_3d_packK5_landing_net_trident_3d_uv_4_slimshi.zip`.

GLOBAL 3D PBR MARINE HARDWARE & ELASTOMER RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT ORTHOGRAPHIC 3D UV SHEETS ONLY: Every image MUST fill its exact canvas edge-to-edge with ZERO 3D object silhouettes, ZERO net frames/handles, ZERO tabletops/backgrounds, ZERO perspective tilt, ZERO harsh white studio glare bars, ZERO text/logos/watermarks! Use strictly neutral sport-fishing landing-net elastomer, CNC metallurgy, and 3D PBR material terminology.
- ITEM 1 CUTOUT MASK RULE: Item 1 MUST be saved as lossless `PNG` (`1024x1024`) with smooth pearl-silver silicone hexagonal ribs isolated cleanly against a 100% pure solid flat `#000000` (RGB 0, 0, 0) pitch-black background inside every hexagon cell (zero fog/glow spilling into the black apertures).
- NORMAL MAP RULE (Items 2 & 4): Strict tangent-space 3D normal maps on neutral flat `#8080FF` (RGB 128, 128, 255) base, zero albedo color, zero baked shadows, zero photographic lighting.
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to verify exact pixel dimensions (`(1024, 1024)` for Items 1–2; `(1024, 512)` for Items 3–4) in `RGB` mode, save Item 1 as lossless `.png` and Items 2–4 at `JPEG quality=92, subsampling=0` using the exact filenames below, assert every file size, and bundle into `fida_3d_packK5_landing_net_trident_3d_uv_4_slimshi.zip` in the current directory.

1. `net_mesh_clear_silicone_honeycomb_cutout_slimshi.png` (1024x1024, PNG)
100% flat top-down orthographic 4-way seamless 3D cutout texture filling the entire 1024x1024 frame edge-to-edge on a 100% pure solid flat #000000 (RGB 0,0,0) pitch-black background: knotless clear-pearl rubberized silicone fish-care landing-net honeycomb mesh lattice (~6 by 6 regular hexagonal cells tiling seamlessly across the 1024x1024 square), composed of smooth rounded 2.2 mm semi-translucent pearl-silver and pale ice-grey virgin silicone elastomer ribs with clean molded knotless 3-way filleted corner junctions, while the interior of every hexagonal opening is 100% pure solid #000000 black with crisp anti-aliased edges and zero grey haze. ZERO net hoop, ZERO handle, ZERO perspective tilt, ZERO text/watermarks.

2. `net_mesh_silicone_honeycomb_normal_map_slimshi.jpg` (1024x1024, JPG)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless texture filling the entire 1024x1024 frame edge-to-edge, matching the exact ~6x6 hexagonal lattice of `net_mesh_clear_silicone_honeycomb_cutout_slimshi.png`, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding smooth rounded cylindrical silicone hexagon rib profiles and softly filleted molded 3-way corner junctions, with flat neutral #8080FF inside each hexagonal opening for crisp wet 3D specular highlights on the landing-net bag.

3. `trident_tigold_fluted_prong_metal_uv_slimshi.jpg` (1024x512, JPG)
100% flat orthographic cylindrical 3D PBR BaseColor UV strip filling the entire 1024x512 frame edge-to-edge, vertically seamless across V=0..1 around the cylinder circumference, soft even delighted studio metallurgy illumination: precision offshore marine landing-gear cylindrical metal surface running horizontally along U — left-to-middle zone U=0.00..0.72 is satin bead-blasted champagne Titanium-Nitride (TiN) PVD-coated alloy featuring two sleek parallel longitudinal CNC-milled fuller flutes along V=0.28 and V=0.72 with subtle brighter satin bevel rims; right zone U=0.72..1.00 transitions smoothly across a clean machined satin collar line into mirror-honed surgical 316L marine stainless steel platinum-silver grain. ZERO 3D object silhouette, ZERO background borders, ZERO harsh white glare bars, ZERO text/watermarks.

4. `trident_collar_sapphire_diamond_knurl_normal_map_slimshi.jpg` (1024x512, JPG)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat orthographic cylindrical UV strip filling the entire 1024x512 frame edge-to-edge, horizontally seamless across U=0..1 around the collar circumference, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: central grip band V=0.15..0.85 encodes razor-sharp CNC-machined 45-degree diamond knurling pyramids; upper and lower border bands V=0.00..0.15 and V=0.85..1.00 encode clean lathe-turned 45-degree chamfer steps, concentric micro-turning lines, and twin recessed O-ring retention grooves for 3D marine locking collars.
```

---

### Pack K6 · `fida_3d_packK6_wateredge_wet_shore_micro_4_slimshi.zip`
**视觉优先级：中（#6）｜3D 临水 `0.2m` 脚下近景湿润岸沿微距无缝贴图**  
- **3D 挂载点**：`js_slimshi/spots_slimshi.js` 与 `js_slimshi/places_slimshi.js` -> 由于钓手站位已推进至距水沿仅 `0.16m–0.32m`，水库/别墅钓台前沿杉木板、江南园林/古桥青石护岸条石、以及溪流/近海湿润鹅卵石滩均直接贴在第一人称镜头脚下近景，换上 1024 微距 PBR + 法线后临水真实感立竿见影！
- **窗口提醒**：可与 `Pack K5` 同窗生成（凑满 `K5 + K6` 共 8 张图即止）。

```text
Please generate the following 4 pure 3D PBR surface texture maps as RGB JPEG files (exact 1024x1024 pixels) and package them into a SINGLE zip archive named `fida_3d_packK6_wateredge_wet_shore_micro_4_slimshi.zip`.

GLOBAL 3D PBR ARCHITECTURAL & SHORELINE MATERIAL RULES (MANDATORY FOR ALL 4 IMAGES):
- PURE FLAT TOP-DOWN SEAMLESS 3D SURFACE MAPS ONLY: Every image MUST be a 100% flat top-down orthographic 4-way seamless tileable 3D PBR surface texture filling the entire 1024x1024 frame edge-to-edge, soft even overcast delighted illumination, ZERO perspective receding dock/shoreline views, ZERO open water surface or sky reflections in frame, ZERO shoes/rods/tackle props, ZERO harsh directional sunlight shadows, ZERO white glare bars, ZERO text/logos/watermarks!
- NORMAL MAP RULE (Items 2 & 4): Items 2 and 4 MUST be strict tangent-space 3D normal maps on a flat neutral #8080FF (RGB 128, 128, 255) base, 4-way seamless across 1024x1024, zero albedo color, zero baked dark shadows, zero photographic lighting.
- PYTHON PIL VERIFICATION: Use Python (PIL/Pillow) with Image.Resampling.LANCZOS to ensure each image is EXACTLY 1024x1024 pixels in `RGB` mode, assert `img.size == (1024, 1024)`, save each file with exact filename below at `JPEG quality=92, subsampling=0`, and bundle all 4 files into `fida_3d_packK6_wateredge_wet_shore_micro_4_slimshi.zip` in the current directory.

1. `shore_wet_weathered_cedar_plank_albedo_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even overcast delighted illumination: weathered lakeside dock planking made of 4 parallel horizontal aged-cedar timber planks running cleanly left-to-right with narrow dark bevelled plank seams at V=0.25, V=0.50, and V=0.75, natural silvered driftwood-taupe and warm damp-umber cedar growth-ring wood grain subtly darkened by fresh lake-water splash moisture along natural wood fibers, tiny countersunk bronze deck-fastener heads near plank edges. ZERO perspective tilt, ZERO open lake water, ZERO harsh shadows, ZERO glare bars, ZERO text/watermarks.

2. `shore_wet_weathered_cedar_plank_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless texture filling the entire 1024x1024 frame edge-to-edge, matching the 4 horizontal planks of `shore_wet_weathered_cedar_plank_albedo_slimshi.jpg`, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding fine weathered cedar earlywood/latewood grain relief, subtle hand-planed adze surface ripples, faint timber check micro-creases, and crisp 4-plank horizontal chamfered seam grooves at V=0.25, V=0.50, and V=0.75.

3. `shore_wet_mossy_bluestone_curb_albedo_slimshi.jpg` (1024x1024)
100% flat top-down orthographic 4-way seamless 3D PBR BaseColor surface texture filling the entire 1024x1024 frame edge-to-edge, soft even overcast delighted illumination: damp traditional Jiangnan waterfront curb stone (hand-chiseled bluestone / qingshi masonry), cool wet slate-charcoal and muted mineral blue-grey limestone grain textured with fine rhythmic parallel bush-hammer and Mason-chisel tooth marks, subtly accented with natural velvety dark-emerald and olive-jade aquatic micro-moss flecks nestled inside damp mineral pores and a single clean mason mortar joint seam. ZERO perspective wall/steps, ZERO puddles with sky glare, ZERO leaves/twigs, ZERO harsh shadows, ZERO text/watermarks.

4. `shore_wet_stream_cobble_moss_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space 3D normal map on neutral flat #8080FF (RGB 128, 128, 255) base, 100% flat top-down orthographic 4-way seamless texture filling the entire 1024x1024 frame edge-to-edge, ZERO albedo color, ZERO baked shadows, ZERO photographic lighting: encoding natural water-polished smooth rounded river cobbles, medium stream pebbles, and tightly nestled wet coarse-gravel interstitial micro-relief purely as clean RGB tangent-space surface-normal vectors for close-up 0.2m stream and coastal waterline foregrounds.
```

---

## 三、附：活鱼微距解剖 `Pack 17 ~ Pack 19`（`v2` 生物精校版）联动复刷指引

除上述 **24 张厨房/抄网/临水近景 3D 贴图（`Pack K1 ~ Pack K6`）** 外，若您有富余生图额度、希望顺手把 **3D 活鱼微距解剖贴图（共 12 张）** 也用全新窗口重刷升级，可直接前往同目录文档：

👉 **`docs_slimshi/ASSET_PROMPTS_3D_MODEL_UV_ATLAS_slimshi.md`（顶部 `Pack 17` ~ `Pack 19`）**

我们已将该文档中的 `Pack 17 ~ Pack 19` 全面升级为 **`v2` 真骨鱼生物学防翻车版**：
1. **`Pack 17`（`fida_3d_pack17_fish_fins_species_cutout_4_slimshi.zip`）**：强制锁定 **`0.25 mm` 发丝级半透明柔韧胶原鳍条**与**干净顺滑扇贝状微弧后缘**（彻底消灭首轮粗竹竿骨架与破烂毛边）。
2. **`Pack 18`（`fida_3d_pack18_fish_mouth_head_operculum_uv_4_slimshi.zip`）**：强制锁定**光滑湿润无鳞银橄榄色真骨鱼唇颚表皮**与**温润珍珠母鸟嘌呤虹彩鳃盖板**（彻底消灭爬行动物鸡皮疙瘩颗粒与外露红血管网）。
3. **`Pack 19`（`fida_3d_pack19_fish_eyes_head_normals_4_slimshi.zip`）**：强制锁定**严格正圆 / 微前倾水滴形真骨鱼瞳孔（`NEVER a slit pupil!`）**与**沉稳金属银香槟 / 古铜橄榄天然鱼眼虹膜**（彻底消灭猫眼/山羊横条狭缝瞳孔与岩浆烈焰红光）。

> **交付方式**：所有生成的 `.zip` 包无需手动解压，直接原封不动丢入 `fida/` 或 `fida/assets_slimshi/custom_slimshi/` 目录即可，由我们一键完成像素质检、3D UV 挂载、对抗式红队门禁校验并自动清理已消费的 `.zip` 归档！
