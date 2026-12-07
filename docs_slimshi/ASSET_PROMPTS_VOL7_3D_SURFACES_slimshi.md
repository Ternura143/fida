# 《Fida 钓场》Vol.7 纯 3D 模型表面精雕贴图总表（6 组一键 `.zip` 批量生图指令 · 共 24 张）

> **版本定位**：`Vol.7 — 100% 3D Mesh UV Surface & Micro-Detail Pack`  
> **严格准则**：
> 1. **0 张 2D 透视风景画 / 0 张孤立小图标**：本卷 24 张资产全部直接贴合包覆在游戏内 **3D 鱼竿握把、渔轮线杯、PE 编织线柱、锻打鱼钩、全息拟饵、江南屋瓦粉墙、冰湖深冰、溪流卵石、潮间带藤壶礁石、水下苦草丛、3D 鱼眼球与鳞片法线、316 不锈钢搭钩与钓箱鱼护** 的真实三维几何体表面。
> 2. **三类工业级 3D 贴图制式**：
>    - **无缝正交 PBR 表面扫描（21 张）**：`100% flat orthographic texture scan, edge-to-edge full bleed, seamless tileable, zero perspective camera angle, zero vignette`；
>    - **纯黑底 `(0,0,0)` 抗锯齿镂空贴图（2 张：`#16` 水下苦草、`#17` 写实鱼眼虹膜）**：`100% solid pure black (#000000, RGB 0,0,0) background`，供 `customCutoutAlphaTex()` 零黑边自动抠图或极坐标球冠映射；
>    - **标准切线空间法线贴图（1 张：`#18` 菱形叠瓦鱼鳞法线）**：中性蓝紫基底 `RGB(128, 128, 255)` / `#8080FF`，零烘焙黑影，直接挂载 `MeshPhysicalMaterial.normalMap`。
> 3. **6 组一键丢给 GPT 出图打包 `.zip`**：每组 4 张（共 24 张），直接复制每组下方的 `text` 代码块发给开启生图与代码解释器的 GPT，即可一次性自动生成 4 张精确尺寸 `.png` 并打包成对应 `.zip` 下载。

---

## 全 24 张 3D 表面贴图总览与 3D Mesh 挂载速查表

| 序号 | 所属压缩包 | 精确文件名（`*_slimshi.png`） | 推荐像素尺寸 | 贴图制式 | 精确挂载的 3D Mesh 与代码模块 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | `Pack A` | `rod_cork_grip_aaaa_pitted_slimshi.png` | `1024 × 1024` | 正交无缝 PBR | `rod_slimshi.js` 飞蝇竿 Full-Wells 软木主握把/尾顶、路亚竿软木把；`reels_slimshi.js` 软木摇臂握丸 |
| **02** | `Pack A` | `rod_eva_camo_highdensity_slimshi.png` | `1024 × 1024` | 正交无缝 PBR | `rod_slimshi.js` 海钓铁板竿（`conv`）/重型水滴轮大物竿前后车削 EVA 握把圆柱；`reels_slimshi.js` EVA 球形握丸 |
| **03** | `Pack A` | `reel_spool_anodized_cnc_gold_slimshi.png` | `1024 × 1024` | 圆柱展开无缝 PBR | `reels_slimshi.js` 纺车轮铝合金线杯裙边（`spoolG`）、水滴轮深 V 线杯翼缘、300 型鼓轮金黑阳极氧化侧盖与线鼓法兰 |
| **04** | `Pack A` | `line_pe_8braid_multicolor_macro_slimshi.png` | `1024 × 1024` | 正交无缝微距 PBR | `reels_slimshi.js` `peSpoolMat()` 满线动态缩放柱体（纺车轮/水滴轮/鼓轮）及近景导环主线微距包覆面 |
| **05** | `Pack B` | `hook_black_nickel_forged_wire_slimshi.png` | `512 × 512` | 正交无缝金属 PBR | `tackle_slimshi.js` `hookMesh()` 单钩、`trebleHook()` 三本钩；`seagear_slimshi.js` `circleHook()` 管付锻打鹰嘴圆钩 |
| **06** | `Pack B` | `lure_minnow_laser_hologram_foil_slimshi.png` | `1024 × 1024` | 正交无缝全息 PBR | `tackle_slimshi.js` 米诺/波爬/慢摇铁板 `lureSkin()` 侧线全息层；`seagear_slimshi.js` 19cm 海钓铅笔与巨物波爬 `seaHoloMat()` |
| **07** | `Pack B` | `lure_softplastic_ribbed_grub_slimshi.png` | `512 × 512` | 正交无缝半透 PBR | `tackle_slimshi.js` `createLure('softbait')` 铅头钩螺纹软虫躯干（`lureBody`）与高频摆动 T 尾圆盘（`paddle`） |
| **08** | `Pack B` | `sinker_lead_oxidized_dimpled_slimshi.png` | `512 × 512` | 正交无缝金属 PBR | `seagear_slimshi.js` `liveRig()` 120g 跑铅通心橄榄坠（`olive_sinker_body`）；`tackle_slimshi.js` 咬铅 `splitShot()` 与铅头球体 |
| **09** | `Pack C` | `arch_jiangnan_grey_clay_roof_tiles_slimshi.png` | `1024 × 1024` | 正交俯视无缝 PBR | `spots_slimshi.js` 私家山庄水榭凉亭 `PL.pavilion()` 攒尖屋面、院墙压顶黛瓦、邻家鱼塘江南民居 `PL.farmhouse()` 坡屋面 |
| **10** | `Pack C` | `arch_whitewashed_stucco_damp_base_slimshi.png` | `1024 × 1024` | 水平无缝立面 PBR | `spots_slimshi.js` 私家山庄环池粉墙 `PL.gardenWall()`、邻家鱼塘江南院落外墙与青砖潮湿勒脚立面网格 |
| **11** | `Pack C` | `arch_weathered_boardwalk_planks_slimshi.png` | `1024 × 1024` | 正交俯视无缝 PBR | `spots_slimshi.js` 水库/山庄临水钓台 `PL.fishingPlatform()`、臭水沟岸壁悬挑老木板台、海港栈桥木板面 |
| **12** | `Pack C` | `arch_cabin_marine_teak_slats_slimshi.png` | `1024 × 1024` | 正交俯视无缝 PBR | `boat_slimshi.js` 9m 远海钓鱼艇 `sportBoat()` 舱盖饰板/踏板/控制台木饰；`gaff_slimshi.js` 铜镖鱼叉缅甸柚木杆身 |
| **13** | `Pack D` | `ice_blue_glacier_deep_cracks_slimshi.png` | `1024 × 1024` | 正交俯视无缝 PBR | `spots3_slimshi.js` 冰湖 `iceSheetMaterial()` 风扫裸露幽蓝黑冰窗口（`tIce`）与 32cm 冰洞钻孔内壁截面 |
| **14** | `Pack D` | `bed_stream_wet_cobblestones_slimshi.png` | `1024 × 1024` | 正交俯视无缝 PBR | `spots2_slimshi.js` 清澈山溪 `buildStream()` 浅滩水下河床网格（`streamBedMat`）与卵石滩涂过渡带 |
| **15** | `Pack D` | `rock_coastal_wet_basalt_barnacles_slimshi.png` | `1024 × 1024` | 正交无缝岩石 PBR | `spots4_slimshi.js` 礁石海岸 `buildCoast()` 浪涌礁盘、海蚀柱基座（`cliffMat`）与潮间带浪拍礁石群（`tidalMossMat`） |
| **16** | `Pack D` | `foliage_underwater_vallisneria_cutout_slimshi.png` | `1024 × 1024` | 纯黑底 `(0,0,0)` 镂空 | `spots_slimshi.js` `weedBeds()` 水库/山庄/急流/邻家浅滩水下水草森林 3D 交叉面片（目视真鱼躲藏草丛） |
| **17** | `Pack E` | `fish_eye_gold_iris_crystalline_slimshi.png` | `512 × 512` | 纯黑底 `(0,0,0)` 圆贴图 | `fish_slimshi.js` 全鱼种 3D 眼球虹膜球冠 `eyeCap()`（`SLOT_MAT.iris` 径向 UV）；兼容 `tackle_slimshi.js` `lureEye()` |
| **18** | `Pack E` | `fish_scales_normal_diamond_slimshi.png` | `1024 × 1024` | 切线法线 `(128,128,255)` | `fish_slimshi.js` 全 41 种鱼体 `bodyMat.normalMap` 与 `FISH_GLSL` 双层清漆黏液法线管线（侧光鳞片立体感翻倍） |
| **19** | `Pack E` | `fish_belly_pearlescent_ventral_slimshi.png` | `1024 × 1024` | 正交无缝生物 PBR | `fish_slimshi.js` 3D 鱼腹（`belly2` 腹中线至下侧线区域）珍珠银白鸟嘌呤微鳞柔光包覆层 |
| **20** | `Pack E` | `crab_carapace_calcified_bumps_slimshi.png` | `1024 × 1024` | 正交无缝甲壳 PBR | `fish_slimshi.js` / `seafood_slimshi.js` 三疣梭子蟹与甲壳类 3D 背甲、螯足钙化疣粒壳面（`map` + `bumpMap`） |
| **21** | `Pack F` | `tool_gaff_brushed_316_steel_slimshi.png` | `512 × 512` | 正交无缝金属 PBR | `gaff_slimshi.js` `createSeaGaff()` 316 不锈钢手工冷锻大物搭钩钩弯 `buildForgedGaffHook()` 与锁紧螺母/系缆桩 |
| **22** | `Pack F` | `prop_tacklebox_molded_abs_carbon_slimshi.png` | `1024 × 1024` | 正交无缝工程 PBR | `spots_slimshi.js` 钓台硬壳坐箱 `swim.box` 防滑顶盖与箱体、岸边/船甲板路亚工具箱 `PL.baitBoxes()` |
| **23** | `Pack F` | `prop_aerated_bucket_frosted_eva_slimshi.png` | `1024 × 1024` | 正交无缝半透 PBR | `spots_slimshi.js` 钓台活饵打水桶/海钓活虾增氧桶 3D 桶身圆柱外壁网格 |
| **24** | `Pack F` | `prop_bamboo_woven_creel_slimshi.png` | `1024 × 1024` | 正交无缝编织 PBR | `spots_slimshi.js` / `spots2_slimshi.js` 山溪与江南钓场传统手工竹编鱼篓鱼护、手工抄网框 3D 构件 |

---

## Pack A：`fida_vol7_rod_reel_4.zip`（鱼竿与渔轮精密机械表面 · 4 张）

### 3D 模型贴合说明
- **镜头权重最高区**：第一人称持竿视角下，鱼竿握把、渔轮线杯与满杯 PE 编织线距离摄像机仅 `18cm ~ 45cm`，微距表面质感直接决定整套钓具的工业真实感。
- **挂载网格**：
  1. `rod_cork_grip_aaaa_pitted_slimshi.png`（`1024×1024`）→ 包覆 `rod_slimshi.js` 飞蝇竿雪茄型/Full-Wells 软木握把车削旋转体（`ROD_MAT.cork`）、路亚竿软木前后把，以及 `reels_slimshi.js` 摇臂软木握丸。
  2. `rod_eva_camo_highdensity_slimshi.png`（`1024×1024`）→ 包覆 `rod_slimshi.js` 海钓铁板竿（`conv`）与重型大物竿高密度防滑 EVA 后握把/前握把圆柱（`ROD_MAT.eva`），以及鼓轮强力 EVA 握丸。
  3. `reel_spool_anodized_cnc_gold_slimshi.png`（`1024×1024`）→ 沿圆周 `U` 方向无缝展开包覆 `reels_slimshi.js` 纺车轮线杯外裙边（`spoolG`）、水滴轮 CNC 浅线杯与海钓鼓轮金黑双色阳极氧化外壳。
  4. `line_pe_8braid_multicolor_macro_slimshi.png`（`1024×1024`）→ 包覆 `reels_slimshi.js` 纺车轮/水滴轮/鼓轮线杯内的满线动态柱体（`peSpoolMat`）以及近景出线主线圆柱。

### 一键复制丢给 GPT 指令块（Pack A）

```text
请帮我连续生成以下 4 张「纯 3D 钓具模型表面 UV 贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到指定像素尺寸，按精确文件名保存为 PNG，并打包成一个压缩包 `fida_vol7_rod_reel_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic texture scan, edge-to-edge full bleed filling 100% of the square 1:1 canvas, seamless tileable on edges, zero perspective camera angle, zero isolated 3D object floating in a studio, zero background, zero vignette, zero drop shadow, zero text/watermark.
- 绝对不要画成「摆在黑色或白色背景里的一根鱼竿或一个渔轮实物照片」！整张画布从左上角到右下角 100% 都是展平的微距材质表皮本身！

1. 文件名：`rod_cork_grip_aaaa_pitted_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable 4K macro PBR surface material of Portuguese AAAA-grade natural turned cork fishing rod grip, stacked 13mm horizontal cork ring bands with subtle natural warm honey-tan to champagne-beige tonal variation between rings, authentic fine horizontal dark-brown lenticel cork pores and pale natural wood-dust filler flecks, velvet-sanded matte organic finish, uniform flat studio diffused lighting across the entire square frame, no cylinder curvature shading, no borders.

2. 文件名：`rod_eva_camo_highdensity_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable macro PBR surface texture of high-density 70-durometer custom saltwater jigging rod EVA foam grip in matte tactical dark camouflage, swirled marbled blend of deep charcoal-black, slate-graphite, and muted abyssal navy-grey closed-cell foam, ultra-fine micro-pitted brushed suede-like non-slip tactile grain, completely flat uniform lighting, no 3D rod tube silhouette, no dark corners.

3. 文件名：`reel_spool_anodized_cnc_gold_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, horizontally seamless unwrapped cylindrical UV metallic PBR texture sheet for a flagship CNC-machined aerospace aluminum fishing reel spool skirt, satin-brushed matte black-gunmetal anodized aluminum base featuring precision-milled diagonal rows of recessed chamfered honeycomb hexagonal lightening pockets, crisp diamond-cut 24K champagne-gold secondary anodized bevel rims gleaming around each machined recess and horizontal gold pinstripe accent grooves, ultra-fine circumferential lathe turn lines, flat front-on material sheet, no curved 3D spool perspective.

4. 文件名：`line_pe_8braid_multicolor_macro_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable extreme macro PBR surface texture of tightly level-wound 8-strand braided UHMWPE (PE 8-carrier) fishing line packed in dense parallel horizontal turns, every individual thin strand clearly showing crisp microscopic 8-carrier diamond-weave helical braid bumps and slick silicone-coated sheen, transitioning smoothly in horizontal metered bands across offshore 5-color depth-marking colors (royal sapphire blue, vivid magenta-pink, emerald green, high-vis tangerine orange, and crisp optic yellow with tiny crisp black-and-white meter marker ticks), completely flat full-frame surface scan, no spool flanges visible.
```

---

## Pack B：`fida_vol7_hooks_lures_4.zip`（鱼钩金属表面与拟饵全息涂装 · 4 张）

### 3D 模型贴合说明
- **应用场景**：上鱼洗腮特写、路亚拟饵水中抽停反光、海钓慢摇铁板与活饵跑铅钓组近景观察。
- **挂载网格**：
  5. `hook_black_nickel_forged_wire_slimshi.png`（`512×512`）→ 包覆 `tackle_slimshi.js` 中 `hookMesh()` / `trebleHook()` 冷锻压扁钩弯 `TubeGeometry` 与 `seagear_slimshi.js` 中 `circleHook()` 管付锻造内弯鹰嘴圆钩金属面。
  6. `lure_minnow_laser_hologram_foil_slimshi.png`（`1024×1024`）→ 包覆 `tackle_slimshi.js` 米诺（`minnow`）、波爬（`popper`）、铁板（`jig`）及 `seagear_slimshi.js` 19cm 海钓铅笔（`pencilLure`）与巨物波爬（`seaPopper`）躯干侧线全息层与 `iridescenceMap`。
  7. `lure_softplastic_ribbed_grub_slimshi.png`（`512×512`）→ 包覆 `tackle_slimshi.js` 铅头钩软虫 `createLure('softbait')` 躯干与摆动 T 尾的果冻半透明材质。
  8. `sinker_lead_oxidized_dimpled_slimshi.png`（`512×512`）→ 包覆 `seagear_slimshi.js` 120g 跑铅通心橄榄坠 `olive_sinker_body`、台钓咬铅 `splitShot()` 与铅头钩球形铅头。

### 一键复制丢给 GPT 指令块（Pack B）

```text
请帮我连续生成以下 4 张「纯 3D 鱼钩、拟饵与铅坠模型表面 UV 贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到指定像素尺寸（第 5、7、8 张为 `512x512`，第 6 张为 `1024x1024`），按精确文件名保存为 PNG，并打包成 `fida_vol7_hooks_lures_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic texture scan, edge-to-edge full bleed filling 100% of the square 1:1 canvas, seamless tileable on all four sides, zero perspective camera angle, zero isolated hook/lure/sinker silhouette, zero background, zero vignette, zero text/watermark.
- 严禁画出鱼钩弯钩外形、假鱼外形或铅坠外形！整张图必须是铺满画布 100% 面积的平直材质微距展开图！

5. 文件名：`hook_black_nickel_forged_wire_slimshi.png`
   精确输出尺寸：`512x512` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable macro metallic PBR surface texture of high-carbon cold-forged black-nickel plated fishing hook steel wire, sleek dark gunmetal-platinum mirror-satin electroplated finish with subtle longitudinal wire-drawing micro-grain, a crisp cold-forged flattened facet band running cleanly along the axis catching cool specular highlights, ultra-hard chemically-sharpened steel luster, uniform flat lighting across entire square canvas, no isolated hook object.

6. 文件名：`lure_minnow_laser_hologram_foil_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable macro PBR surface sheet of Japanese tournament minnow and metal-jig prismatic laser hologram fish-scale foil under crystal-clear urethane gloss coat, overlapping diamond imbricated fish-scale embossing filled with micro-fractured crushed-diamond prism facets refracting dazzling silver-chrome, electric cyan, pearl-gold, and subtle magenta-violet spectral iridescence, completely flat edge-to-edge material scan, no fish eyes, no lure body contour.

7. 文件名：`lure_softplastic_ribbed_grub_slimshi.png`
   精确输出尺寸：`512x512` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable macro PBR surface texture of translucent watermelon-chartreuse soft-plastic ribbed grub lure material, parallel horizontal molded annular silicone ribs with glowing subsurface jelly translucency in the thinner grooves, suspended sparkling 24K gold hexagonal glitter flakes and tiny black-pepper specks embedded deep inside the supple glossy plastisol gel, wet attractant-oil sheen, flat full-bleed surface scan, no isolated worm shape.

8. 文件名：`sinker_lead_oxidized_dimpled_slimshi.png`
   精确输出尺寸：`512x512` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, seamless tileable macro PBR metallic surface texture of weathered cast fishing sinker lead metal, dull heavy oxidized pewter-slate grey lead alloy mottled with dusty chalk-grey natural lead-oxide patina, authentic microscopic sand-casting dimples, faint river-pebble impact dents and fine rock-scrape micro-scratches, uniform diffused lighting filling 100% of the frame, no isolated sinker sphere, no background.
```

---

## Pack C：`fida_vol7_architecture_4.zip`（八大钓场 3D 建筑屋瓦墙体表面 · 4 张）

### 3D 模型贴合说明
- **应用场景**：消除江南山庄、邻家鱼塘、水库栈道、臭水沟木台与远海钓鱼艇大面积建筑/甲板 3D 几何体的程序化平涂感。
- **挂载网格**：
  9. `arch_jiangnan_grey_clay_roof_tiles_slimshi.png`（`1024×1024`）→ 贴合 `spots_slimshi.js` 中私家山庄水榭凉亭 `PL.pavilion()` 屋面、粉墙黛瓦压顶与邻家鱼塘江南农舍 `PL.farmhouse()` 坡屋顶 3D 网格。
  10. `arch_whitewashed_stucco_damp_base_slimshi.png`（`1024×1024`）→ 水平 `wrapS` 无缝包覆 `spots_slimshi.js` 中私家山庄与邻家鱼塘 `PL.gardenWall()`、`PL.farmhouse()` 白墙立面（底部自带返潮水渍与青砖勒脚）。
  11. `arch_weathered_boardwalk_planks_slimshi.png`（`1024×1024`）→ 贴合水库/山庄钓台 `PL.fishingPlatform()`、臭水沟岸壁悬挑旧榆木板台（`ditchBoardMat`）及海港栈桥木板。
  12. `arch_cabin_marine_teak_slats_slimshi.png`（`1024×1024`）→ 贴合 `boat_slimshi.js` 9 米远海钓鱼艇 `sportBoat()` 船舱盖板/踏板柚木嵌条与 `gaff_slimshi.js` 鱼叉缅甸柚木主杆。

### 一键复制丢给 GPT 指令块（Pack C）

```text
请帮我连续生成以下 4 张「纯 3D 建筑屋面、墙体与栈道甲板 PBR 表面贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素，按精确文件名保存为 PNG，并打包成 `fida_vol7_architecture_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic texture scan, edge-to-edge full bleed filling 100% of the square 1:1 canvas, zero perspective camera angle, zero sky, zero ground perspective, zero text/watermark.
- 绝对不要画带透视变形的整栋房子、屋檐角或栈桥远景！必须像正对墙面或正垂直俯拍屋面/木板那样的纯平正交游戏材质贴图！

9. 文件名：`arch_jiangnan_grey_clay_roof_tiles_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR architectural roof texture of traditional Jiangnan Suzhou-style small dark-grey unglazed clay roof tiles (Xiaoqingwa), neat vertical channels of overlapping concave and convex curved fish-scale clay tiles running strictly parallel from top to bottom, weathered charcoal-slate and misty blue-grey terracotta tones with natural rainwater patina and tiny velvety olive-green moss tucked inside damp tile overlaps, overcast diffused daylight, no roof ridge, no sky.

10. 文件名：`arch_whitewashed_stucco_damp_base_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, horizontally seamless front-on architectural wall PBR texture of a traditional Huizhou and Jiangnan courtyard whitewashed lime-stucco wall, upper 78% featuring hand-troweled warm off-white matte plaster with subtle aged crazing cracks, faint vertical grey rainwater weathering streaks, and delicate patchy dampness, transitioning along a level horizontal masonry joint in the bottom 22% into a damp dark blue-grey clay brick plinth base (Lejiao) with subtle green moss creeping up the mortar seams, left and right vertical edges matching seamlessly, flat overcast lighting.

11. 文件名：`arch_weathered_boardwalk_planks_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR wood deck texture of an aged lakeside fishing boardwalk built from 7 parallel horizontal rough-sawn weathered elm timber planks, sun-bleached silver-grey and warm driftwood-taupe cathedral wood grain with fine checking splits, recessed oxidized iron nail heads in pairs near plank joints, and crisp straight dark shadow seams between planks, completely flat overhead scan, no perspective foreshortening.

12. 文件名：`arch_cabin_marine_teak_slats_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR marine decking texture of luxury sportfishing yacht cabin Burmese teak slats with black Sikaflex caulked seams, strictly parallel straight vertical golden-honey and warm amber-brown quarter-sawn teak wood strips separated by crisp 4mm flush matte-black marine rubber caulking lines, rich natural teak oil satin sheen with a few tiny clear saltwater droplets, uniform flat daylight, zero camera tilt.
```

---

## Pack D：`fida_vol7_terrain_ice_4.zip`（水底河床、礁石与冰湖深冰裂纹 · 4 张）

### 3D 模型贴合说明
- **应用场景**：提升冰湖钻孔脚下深冰纵深感、山溪清澈见底的水下五彩卵石滩、海岸潮间带浪拍藤壶礁盘，以及水下浅滩目视真鱼（`sightfish_slimshi.js`）穿梭躲藏的半透明苦草森林。
- **挂载网格**：
  13. `ice_blue_glacier_deep_cracks_slimshi.png`（`1024×1024`）→ 绑定 `spots3_slimshi.js` 冰湖 `iceSheetMaterial()` 的 `tIce` 风吹裸露净冰窗口与钻孔冰壁。
  14. `bed_stream_wet_cobblestones_slimshi.png`（`1024×1024`）→ 绑定 `spots2_slimshi.js` 清澈山溪 `streamBedMat` 水下浅滩地形网格。
  15. `rock_coastal_wet_basalt_barnacles_slimshi.png`（`1024×1024`）→ 绑定 `spots4_slimshi.js` 礁石海岸潮间带礁盘、海蚀柱基座 `cliffMat` 与浪涌巨石 `tidalMossMat`。
  16. `foliage_underwater_vallisneria_cutout_slimshi.png`（`1024×1024`）→ **纯黑底 `(0,0,0)` 镂空贴图**，经 `customCutoutAlphaTex()` 自动提取平滑透明通道，挂载至 `spots_slimshi.js` `weedBeds()` 的 3D 水草交叉面片集群。

### 一键复制丢给 GPT 指令块（Pack D）

```text
请帮我连续生成以下 4 张「纯 3D 地形河床、深冰与水下镂空水草贴图」（前 3 张为满幅四方无缝正交贴图，第 16 张为纯黑底 `#000000` 3D 水草镂空面片贴图），全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素（并确保第 16 张外框与背景像素严格收敛为纯黑 `RGB(0,0,0)`），按精确文件名保存为 PNG，打包成 `fida_vol7_terrain_ice_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 第 13~15 张：100% flat orthographic texture scan, edge-to-edge full bleed, 4-way seamless tileable, zero perspective camera angle, zero horizon, zero text/watermark.
- 第 16 张：100% flat front-on orthographic 3D foliage cutout card isolated on a 100% solid pure black (#000000, RGB 0,0,0) background with clean crisp edges for alpha extraction, zero water haze, zero text/watermark.

13. 文件名：`ice_blue_glacier_deep_cracks_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR surface texture looking straight down into thick clear boreal frozen lake black-blue ice, deep translucent abyssal Prussian-blue and glacial-cyan ice depth suspending multi-layered clusters of tiny frozen white air bubbles at varying depths, intersected by razor-sharp silver-white internal stress fracture veins and crystalline refraction planes, glassy wind-polished ice surface with light frost micro-scratches, no snowbanks, no horizon.

14. 文件名：`bed_stream_wet_cobblestones_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR riverbed texture of a crystal-clear mountain trout stream shallow bed, naturally assorted smooth water-worn multicolored river cobblestones and rounded pebbles (warm ochre sandstone, speckled grey granite, jade-green slate, rusty quartz, and dark basalt) nestled in coarse golden-tan river sand and fine gravel, subtle wet underwater biofilm sheen without harsh air-surface glare, even top-down daylight.

15. 文件名：`rock_coastal_wet_basalt_barnacles_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable PBR intertidal rock surface texture of wet dark volcanic coastal basalt encrusted with marine life, rugged glistening wet charcoal-black basalt stone crevices densely colonized by clusters of chalky-white volcano-shaped acorn barnacles, jagged grey rock-oyster shells, and small patches of slick dark olive-green sea-lettuce algae film, high micro-relief detail, flat overcast coastal lighting.

16. 文件名：`foliage_underwater_vallisneria_cutout_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic 3D game foliage billboard cutout texture isolated on a 100% solid pure black (#000000, RGB 0,0,0) background, zero perspective camera angle, zero text/watermark, a lush clump of submerged aquatic Vallisneria spiralis (freshwater eelgrass / tape-grass) growing upward from a neat root base near the bottom center, 10 graceful slender undulating semi-translucent emerald-green and olive-jade ribbon leaves with visible fine parallel cellular venation and gently curved tips, strict 10% solid pure black (#000000) empty margin on left, right, and top edges, razor-clean anti-aliased leaf silhouettes with zero blue/green water fog or bubbles in the black background.
```

---

## Pack E：`fida_vol7_fish_micro_4.zip`（3D 鱼类点睛器官与微距法线 · 4 张）

### 3D 模型贴合说明
- **四两拨千斤的全局增益**：不针对单一鱼种，而是直接升级 `fish_slimshi.js` 全部 41 种水生生物共享的核心三维器官与 PBR 渲染通道！
- **挂载网格**：
  17. `fish_eye_gold_iris_crystalline_slimshi.png`（`512×512`）→ **纯黑底 `(0,0,0)` 正圆极坐标鱼眼贴图**，挂载至 `fish_slimshi.js` 全部 3D 鱼眼球虹膜球冠 `eyeCap(er * 1.004, Math.PI * 0.42)`（`SLOT_MAT.iris`，UV 中心 `(0.5, 0.5)` 对准瞳孔中心，外侧已经覆有独立动态高光透明角膜 `corneaMat`，因此贴图本身保留深邃晶状体与鎏金虹膜丝纹，不烘死白反光点）。
  18. `fish_scales_normal_diamond_slimshi.png`（`1024×1024`）→ **标准切线空间蓝紫法线贴图 `RGB(128,128,255)`**，叠加至 `fish_slimshi.js` 全部有鳞鱼种 `bodyMat.normalMap`，让 `FISH_GLSL` 的侧光鳞片断光与鸟嘌呤虹彩立体感翻倍。
  19. `fish_belly_pearlescent_ventral_slimshi.png`（`1024×1024`）→ 融合包覆 3D 鱼体腹部下缘（`v` 腹中线区间），赋予真实珍珠母贝银白柔光与极细腹鳞肌理。
  20. `crab_carapace_calcified_bumps_slimshi.png`（`1024×1024`）→ 包覆 `seafood_slimshi.js`（由 `fish_slimshi.js` 统一入口构建）的三疣梭子蟹 3D 背甲与双螯钙化颗粒壳体。

### 一键复制丢给 GPT 指令块（Pack E）

```text
请帮我连续生成以下 4 张「3D 鱼体点睛器官、标准切线空间鱼鳞法线与甲壳微距贴图」（第 17 张为 `512x512` 纯黑底正圆鱼眼 UV 贴图，第 18 张为 `1024x1024` 标准蓝紫色切线空间法线贴图 `#8080FF`，第 19~20 张为 `1024x1024` 满幅四方无缝生物表皮贴图），全部完成后使用 Python (Pillow) 严格校验像素尺寸（第 17 张确保四角纯黑 `RGB(0,0,0)`，第 18 张确保通道均值接近切线法线标准 `(128, 128, 255)`），按精确文件名保存为 PNG，打包成 `fida_vol7_fish_micro_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- zero perspective camera angle, zero text/watermark.
- 第 17 张为正中心圆形虹膜+瞳孔 UV 贴图（四周纯黑 `RGB(0,0,0)`）；第 18 张必须是纯粹的蓝紫色游戏引擎 Tangent-Space Normal Map（严禁画成黑白灰凹凸图或彩色照片！）；第 19、20 张必须 100% edge-to-edge full bleed 无缝铺满画布！

17. 文件名：`fish_eye_gold_iris_crystalline_slimshi.png`
    精确输出尺寸：`512x512` (1:1)
    生图 Prompt：
    100% flat orthographic front-on circular 3D fish eyeball iris UV map centered on a 100% solid pure black (#000000, RGB 0,0,0) background with an 8% pure black outer margin, zero perspective camera angle, zero text/watermark, intricate photorealistic wild gamefish iris featuring radiant metallic 24K gold, burnished amber, and bronze guanine radial fibers with fine dark chromatophore speckles and a dark outer limbal ring, surrounding a deep wet abyssal jet-black central pupil rimmed by a razor-thin luminous golden aphakic inner ring, symmetrical radial lighting with NO harsh baked white window reflection blocking the pupil (cornea specular is rendered in 3D engine), no surrounding fish scales or eyelids.

18. 文件名：`fish_scales_normal_diamond_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic game-engine tangent-space normal map, edge-to-edge full bleed, 4-way seamless tileable, zero perspective camera angle, zero text/watermark, strict neutral lavender-blue tangent normal base color (#8080FF, RGB 128, 128, 255), regular imbricated diamond-pattern overlapping fish scales oriented horizontally, each gently domed scale plate showing fine longitudinal scale radii grooves and crisp overlapping posterior rim bevels encoded purely as RGB surface normal vectors (soft magenta-pink on right-facing slopes, soft cyan-green on top-facing slopes, pure #8080FF on flat centers), zero black shadows, zero greyscale ambient occlusion, zero albedo color.

19. 文件名：`fish_belly_pearlescent_ventral_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable macro biological PBR skin texture of a live fish ventral belly surface, luminous pearlescent ivory-white and liquid silver guanine skin covered in ultra-fine delicate overlapping ventral micro-scales, subtle opalescent mother-of-pearl hints of pale rose-champagne and icy aqua iridescence under a moist clear mucus sheen, clean bright ventral coloration without dark dorsal blotches, uniform flat studio light.

20. 文件名：`crab_carapace_calcified_bumps_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable macro biological PBR shell texture of a live marine swimming crab (Portunus trituberculatus) and spiny crustacean dorsal carapace, hard wet calcified chitinous shell in mottled olive-bronze, brownish-slate, and subtle coastal violet-blue undertones, richly textured with dense raised creamy-white calcified tubercles, stellate mineral granules, and shallow anatomical shell pits, glistening wet seawater finish, no crab legs, no eyes, full-frame shell surface only.
```

---

## Pack F：`fida_vol7_tools_props_4.zip`（起鱼重器、钓箱与增氧桶 3D 构件 · 4 张）

### 3D 模型贴合说明
- **应用场景**：船舷搭钩一击刺鱼上船特写（`gaff_slimshi.js`），以及岸钓/船钓低头调整装备时脚边的 3D 钓箱、活饵增氧桶与传统竹鱼篓近景细节。
- **挂载网格**：
  21. `tool_gaff_brushed_316_steel_slimshi.png`（`512×512`）→ 包覆 `gaff_slimshi.js` 中 `createSeaGaff()` 海钓重型船钩的 316 不锈钢冷锻钩弯 `buildForgedGaffHook(mats.steel316)` 与六角锁母。
  22. `prop_tacklebox_molded_abs_carbon_slimshi.png`（`1024×1024`）→ 包覆 `spots_slimshi.js` 钓台坐箱 `swim.box` 顶盖/箱壁与路亚工具箱 `PL.baitBoxes()`。
  23. `prop_aerated_bucket_frosted_eva_slimshi.png`（`1024×1024`）→ 包覆钓台活水打水桶与海钓活虾增氧桶 `bucket` 圆柱桶身外壁。
  24. `prop_bamboo_woven_creel_slimshi.png`（`1024×1024`）→ 包覆山溪/山庄/水库传统竹编鱼护鱼篓与手工青竹抄网框 3D 构件。

### 一键复制丢给 GPT 指令块（Pack F）

```text
请帮我连续生成以下 4 张「纯 3D 起鱼搭钩、硬壳钓箱、EVA 增氧桶与手工竹鱼护表面 PBR 贴图」（第 21 张为 `512x512`，第 22~24 张为 `1024x1024`），全部完成后使用 Python (Pillow) 严格校验并缩放到指定像素尺寸，按精确文件名保存为 PNG，并打包成 `fida_vol7_tools_props_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic texture scan, edge-to-edge full bleed filling 100% of the square 1:1 canvas, 4-way seamless tileable, zero perspective camera angle, zero isolated tool/box/bucket/basket object, zero background, zero vignette, zero text/watermark.
- 绝对不要画整把搭钩、整个钓箱、整只水桶或整只竹篓的立面照片！100% 画布面积必须全是展平的表面材质肌理！

21. 文件名：`tool_gaff_brushed_316_steel_slimshi.png`
    精确输出尺寸：`512x512` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable macro metallic PBR surface texture of hand-forged marine 316 stainless steel offshore fishing gaff metal, bright cool silver-chromium alloy with crisp directional satin-brushed abrasive grain running vertically, subtle cold-forged bevel planishing facets, fine battle-worn hairline scratches from gaffing pelagic gamefish jaws, and microscopic dried sea-salt specks, uniform studio diffused reflections, no isolated hook silhouette.

22. 文件名：`prop_tacklebox_molded_abs_carbon_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable top-down PBR industrial material texture of a heavy-duty molded ABS tackle seat-box non-slip lid (Meiho / Daiwa tournament style), matte dark gunmetal-charcoal impact-resistant polymer embossed with a crisp micro-molded 3D carbon-twill weave pattern and subtle raised geometric anti-skid grip ribs, faint outdoor scuff marks and a few tiny morning-dew water droplets, completely flat overhead scan, no latches, no logos, no box edges.

23. 文件名：`prop_aerated_bucket_frosted_eva_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable PBR surface texture of a heavy-duty frosted translucent EVA live-bait aerated bucket wall, thick supple milky ice-grey and pale seafoam-tinted semi-translucent thermoplastic elastomer heat-embossed with a crisp fine diagonal diamond-grid reinforcement texture, beaded with realistic cool condensation mist and tiny glistening spherical water droplets on the outer surface, flat front-on lighting, no handles, no zippers, no bucket rim.

24. 文件名：`prop_bamboo_woven_creel_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic texture scan, edge-to-edge full bleed, zero perspective camera angle, zero text/watermark, 4-way seamless tileable macro PBR craft surface texture of a traditional hand-woven Chinese split-bamboo fishing creel and landing-net rim, tightly interlaced 6mm-wide strips of aged golden-amber and olive-green outer moso bamboo skin in a crisp 2-over-2 herringbone twill weave, natural glossy bamboo silica patina, subtle organic node marks, and crisp tactile depth where damp bamboo splints weave over and under each other, even diffused daylight.
```

---

## 入库前 Pillow 自动体检标准与引擎注册速查

当 6 个 `.zip`（共 24 张 `*_slimshi.png`）下载解压后，可直接复用与 `docs_slimshi/ASSET_REGEN_AND_NEXT_BATCH_slimshi.md` 相同的像素质检与入库流水线：

1. **满幅平铺防翻车检测（针对 `#01 ~ #15`、`#19 ~ #24` 共 21 张无缝 PBR 贴图）**：
   - 校验四角 `32×32` 区域均值亮度与中心区域亮度差 `|corner_lum - center_lum| < 35`，确保 GPT 没有偷懒画成「黑色或白色背景中间摆一个独立物体」；
   - 校验左右接缝跳变率 `lr_ratio < 2.2x`（其中 `#10 arch_whitewashed_stucco_damp_base_slimshi` 仅要求左右无缝 `wrapS`，上下为墙顶至青砖勒脚方向 `ClampToEdgeWrapping`）。
2. **纯黑抠图底检测（针对 `#16` 水下苦草、`#17` 写实鱼眼虹膜）**：
   - 校验四边 `4px` 外框像素 `99%+` 满足 `max(R, G, B) <= 8`，无触边裁切，可直接交由 `customtex_slimshi.js` 的 `customCutoutAlphaTex()` 提取平滑抗锯齿 Alpha 或直接以球冠极坐标 UV 映射。
3. **切线空间法线检测（针对 `#18 fish_scales_normal_diamond_slimshi`）**：
   - 校验全图通道均值落在 `R ∈ [118, 138]`、`G ∈ [118, 138]`、`B ∈ [235, 255]`，挂载时务必设置 `{ srgb: false }`（线性空间 `THREE.NoColorSpace`），避免伽马矫正导致法线偏斜。
4. **一键入库路径**：
   - 转存至 `/Users/slimshi/VSCode/Tencent/fishing-game/fida/assets_slimshi/custom_slimshi/*_slimshi.jpg`（质量 `quality=92, subsampling=0`），并将 24 个词干加入 `js_slimshi/customtex_slimshi.js` 的 `OPTIONAL_CUSTOM_STEMS` 集合即可零 404 热插拔生效。
