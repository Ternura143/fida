# 《Fida 钓场》纯 3D 模型微距 UV / 法线 / 镂空贴图一键复制总表（Pack 17 ~ Pack 24）

> **100% 纯 3D 网格挂载专用（ZERO 2D UI 卡片 / ZERO 平面海报 / ZERO 静态背景）**：本表全部 **8 个 `.zip` 包（共 32 张 `*_slimshi.png`）** 均严格对齐《Fida 钓场》真实 Three.js 3D 几何体的 `uv` 展开方向、极坐标中心、无缝包裹轴向与 `customCutoutAlphaTex` 纯黑去底规范，专用于直接挂载到鱼体微距解剖部位、锻打鱼钩与绑钩线结、PE/碳素鱼线微距表面、以及鱼竿导环与鱼轮精密 CNC 零件的 `MeshStandardMaterial` / `MeshPhysicalMaterial`（`map` / `normalMap` / `roughnessMap` / `alphaMap`）。  
> **用法**：按视觉冲击力从高到低排序，点击任意代码块右上角 `Copy` 整块发给 GPT，即可直接下载对应 4 合 1 `.zip` 丢入 `assets_slimshi/custom_slimshi/` 并在 3 分钟内完成挂载。

---

### Pack 17 · `fida_3d_pack17_fish_fins_species_cutout_4_slimshi.zip`

挂载目标：`js_slimshi/fish_slimshi.js` -> `finMesh()` 极坐标鳍条网格与 `makeFishMaterial('finSoft' | 'finSpiny')`（按鱼种 `L.caudal` 挂载叉尾 / 圆截尾 / 新月镰刀尾与胸腹偶鳍）。  
贴图通道与 UV 规范：通过 `customCutoutAlphaTex(..., { clampEdge: true, translucency: 0.24 })` 解码 `#000000` 纯黑背景为无黑边 RGBA；`U=0`（左边缘）紧贴鱼体鳍基肉质根部，`U=1`（右边缘）为半透明分叉鳍膜外缘，`V=0..1` 纵向跨越全部鳍条。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack17_fish_fins_species_cutout_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral aquatic-biology, ichthyology, and 3D PBR texture language.
- Every image is a 100% flat orthographic 3D UV cutout fin-membrane sheet isolated on a 100% pure solid flat #000000 pitch-black background, zero perspective, zero studio glare bar, zero smoke/glow halo spilling into the black background, zero text/logos/watermarks.
- STRICT 3D FIN UV ORIENTATION: Left edge (U=0.00..0.04) is the anatomical fleshy fin root where rays attach continuously into the fish body across V=0.05..0.95; rays fan and branch horizontally rightward toward the right edge (U=0.88..0.95), leaving a clean scalloped #000000 black outer margin at U=0.95..1.00 and thin #000000 black top/bottom borders at V=0.00..0.04 and V=0.96..1.00.
- Do NOT draw a whole fish body; render ONLY the unwrapped fin membrane and bony ray fan sheet.
- Validate exact pixel sizes (1024x1024) with Python and save using the exact filenames below.

1. `fish_fin_caudal_forked_carp_cutout_slimshi.png` (1024x1024)
100% flat orthographic delighted 3D fin UV cutout sheet on pure #000000 pitch-black background, freshwater cyprinid forked caudal fin membrane (carp, crucian, koi, bream, culter), left edge (U=0) has warm bronze-amber and muted rosy vascular fleshy fin-root tissue spanning V=0.05..0.95, 20 segmented bony soft rays (lepidotrichia) with crisp bamboo-like arthrodial joints running left-to-right and splitting dichotomously at U=0.50 and U=0.76 into delicate twin-forked actinotrichia tips, thicker golden-brown marginal principal rays along upper (V=0.78..0.94) and lower (V=0.06..0.22) lobes with a more gossamer semi-translucent tea-amber central web around V=0.40..0.60, naturally scalloped and slightly frayed outer trailing membrane edge ending cleanly against pure #000000 black at U=0.90..0.96.

2. `fish_fin_caudal_speckled_trout_grouper_cutout_slimshi.png` (1024x1024)
100% flat orthographic delighted 3D fin UV cutout sheet on pure #000000 pitch-black background, salmonid and reef-predator rounded-truncate caudal and soft-dorsal fin membrane (rainbow trout, brown trout, salmon, grouper, mandarin fish), left edge (U=0) starts with rich olive-umber and warm coral-brown fleshy fin-base skin spanning V=0.05..0.95, 22 articulated branched bony rays radiating horizontally to U=0.93, translucent olive-rose inter-ray collagen web densely patterned with crisp organic dark espresso-black and russet chromatophore spots arranged in natural staggered rows between the rays, subtle creamy-ivory outer edge tint on the upper margin (V=0.92..0.95), scalloped inter-ray notches terminating cleanly into pure #000000 black with zero dark fringe blur.

3. `fish_fin_caudal_pelagic_lunate_sickle_cutout_slimshi.png` (1024x1024)
100% flat orthographic delighted 3D fin UV cutout sheet on pure #000000 pitch-black background, high-speed offshore pelagic lunate sickle caudal fin membrane (bluefin tuna, marlin, skipjack, yellowtail), left edge (U=0) anchored by dense metallic gunmetal-indigo and dark slate-blue muscular keel root spanning V=0.06..0.94, tightly packed rigid fused bony fin rays sweeping left-to-right with razor-crisp longitudinal ridges, subtle electric cobalt-blue sheen along the thickened upper and lower leading-edge lobes and steely silver-smoke translucency with fine dark trailing striations at the outer margin (U=0.86..0.95), crisp hydrodynamic V-notched trailing edge isolated cleanly on pure #000000 pitch-black.

4. `fish_fin_pectoral_gossamer_fan_cutout_slimshi.png` (1024x1024)
100% flat orthographic delighted 3D fin UV cutout sheet on pure #000000 pitch-black background, delicate translucent paired pectoral and pelvic silk-fan fin membrane, left edge (U=0) features a compact pearlescent cream-pink and pale gold axillary muscular root spanning V=0.08..0.92, a reinforced unbranched ivory-amber leading marginal ray along the upper border (V=0.88..0.94) and 16 progressively finer dichotomous soft rays fanning across V=0.08..0.88 toward the right edge, ultra-thin gossamer champagne-clear inter-ray membrane with microscopic collagen fibrils and faint iridescent pearl sheen, feathered scalloped outer rim fading crisply to pure #000000 black at U=0.90..0.96.
```

---

### Pack 18 · `fida_3d_pack18_fish_mouth_head_operculum_uv_4_slimshi.zip`

挂载目标：`js_slimshi/fish_slimshi.js` -> `bodyGeometry()` 唇环（`LIP_RINGS`）与鳃盖板（`plateOf` / `fuseGill`），以及 `getFishTemplate()` 口腔内壁网格 `SLOT_MAT.cavity`（`cuv = [dk, j/segs]`）。  
贴图通道与 UV 规范：第 1、2、4 张（`1024x512`）对齐口腔 `cavity` UV（`U=0` 左端唇颚缘 -> `U=0.5` 上颚褶皱 -> `U=1` 右端咽喉鳃弓裂；`V=0.5` 上颚顶，`V=0/1` 舌底）；第 3 张（`1024x1024`）对齐头部鳃盖 `fuseGill`（`U=0` 鳃盖游离后缘 -> `U=1` 前鳃盖缝与吻部，`V=0` 腹侧鳃条 -> `V=1` 背侧颅顶）。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack18_fish_mouth_head_operculum_uv_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral ichthyology, aquatic anatomy, and 3D PBR material language.
- Items 1, 2, and 3 are 100% flat orthographic delighted PBR BaseColor UV maps, edge-to-edge full bleed, zero harsh directional shadows, zero white specular glare bars, zero perspective, zero text/watermark.
- Item 4 is a Strict tangent-space normal map, edge-to-edge full bleed, neutral flat base #8080FF (RGB 128,128,255), zero albedo color, zero baked shadows, zero photographic lighting.
- No whole fish portrait or side-view illustration; unwrap purely as flat 2D surface UV sheets matching the exact U/V coordinates specified.
- Validate exact pixel sizes with Python and save using the exact filenames below.

1. `fish_mouth_cyprinid_protrusible_lips_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor 3D UV map, edge-to-edge full bleed, zero white glare bar, zero perspective, unwrapped oral and lip mucosa of a freshwater cyprinid fish (carp, crucian, koi), horizontal U-axis runs from left edge U=0.0 (plump fleshy protrusible premaxilla and dentary wet lip skin in warm rosy-taupe, muted bronze-beige, and fine sensory taste-bud papillae) through middle U=0.25..0.68 (pale pearlescent-pink fleshy palatal organ with soft transverse cushion ridges along the central V=0.50 roof and smooth moist sublingual floor near V=0.0 and V=1.0, vertically seamless across top/bottom edges) to right edge U=0.70..1.0 (deep vascular rose-crimson pharyngeal throat folds and subtle ivory pharyngeal pad), physically clean diffuse albedo ready for wet clearcoat shading.

2. `fish_mouth_predator_toothed_jaw_gill_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor 3D UV map, edge-to-edge full bleed, zero white glare bar, zero perspective, unwrapped inner jaw rim, toothed palate, and gill-arch throat of a predatory fish (bass, mandarin fish, pike, trout, grouper), horizontal U-axis runs from left edge U=0.0..0.18 (tough olive-grey and mottled dark-slate jaw gum margin studded with dense pale-ivory villiform tooth-pad sockets and canine root alveoli) through middle U=0.18..0.65 (cartilaginous pale bone-pink vaulted palate along V=0.50 with an elongated central vomerine fine-tooth patch, longitudinal mucosal striae, and muscular tongue bed near V=0.0/1.0, vertically seamless) to right edge U=0.65..1.0 (four curved ivory-cream cartilaginous gill arches lined with comb-like gill rakers and oxygenated deep crimson gill filaments visible in the inter-arch clefts).

3. `fish_head_operculum_nacreous_cheek_uv_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor 3D UV map, edge-to-edge full bleed, zero white glare bar, zero perspective, unwrapped teleost fish gill-cover (operculum), cheek, and anterior cranial-snout skin patch, left edge U=0.0..0.12 shows the thin translucent pale-ivory opercular membrane rim with a faint rose-crimson vascular gill flush beneath and 4 curved ventral branchiostegal ray bands near bottom V=0.0..0.22, central zone U=0.12..0.68 features a luminous mother-of-pearl nacreous cheek and opercle bone plate blending champagne-silver, subtle pink-emerald guanine iridescence, and fine radial bony striations fanning from right to left, right zone U=0.68..1.0 transitions across a crisp crescent preopercle suture line into scaleless smooth olive-bronze cranial plate and snout skin dotted with tiny lateral-line sensory neuromast pores toward top V=0.75..1.0.

4. `fish_mouth_lips_palate_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching the 1024x512 fish oral-cavity and lip UV layout (vertically seamless across V=0/1): left zone U=0.0..0.20 encodes fleshy lip-fold wrinkles, micro-papillae bumps, and raspy villiform jaw tooth-pad micro-cones; middle zone U=0.20..0.68 encodes arched transverse palatal mucosal rugae, a raised central vomerine tooth-patch relief along V=0.50, and longitudinal floor folds; right zone U=0.68..1.0 encodes four parallel curved gill-arch ridges with fine comb-like gill-raker serrations encoded purely as RGB surface-normal vectors.
```

---

### Pack 19 · `fida_3d_pack19_fish_eyes_head_normals_4_slimshi.zip`

挂载目标：`js_slimshi/fish_slimshi.js` -> `eyeCap()` 球冠虹膜网格 `SLOT_MAT.iris`（按鱼种家族区分锦鲤红金 / 深海银蓝 / 掠食者翠琥珀三套虹膜）与 `paintSkin` / `plateOf` 鱼头鳃盖法线层。  
贴图通道与 UV 规范：前 3 张为球冠极坐标 `map`（中心 `(0.5, 0.5)` 为微前倾水滴形黑瞳，`r=0.5` 为巩膜暗环，`clampEdge: true`，严禁烘焙假白光斑，高光由外层独立 `cornea` 球冠实时计算）；第 4 张为 `#8080FF` 头部鳃盖与感官孔法线贴图。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack19_fish_eyes_head_normals_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral ichthyology, ocular anatomy, and 3D PBR texture language.
- Items 1, 2, and 3 are 100% flat orthographic delighted polar-UV PBR BaseColor iris maps centered at exact (0.5, 0.5), zero baked white window/softbox glare spots (real-time 3D corneal dome handles specular reflections!), zero perspective, zero text/watermark.
- Item 4 is a Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting.
- Validate exact pixel sizes (1024x1024) with Python and save using the exact filenames below.

1. `fish_eye_iris_koi_carp_rubygold_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor polar-UV fish iris map centered at exact (512, 512), zero white specular glare spot, zero perspective: center radius 0.00..0.19 is a deep abyssal velvet-black teleost pupil with a subtle natural anterior tear-duct taper toward the right (+U) and a razor-crisp metallic 24K gold pupillary collarette ring at radius 0.19..0.22; iris stroma from radius 0.22..0.45 glows with rich burnished antique-gold guanine platelets interwoven with vivid vermilion-ruby and cinnabar-orange chromatophore radial filaments and delicate dark stromal crypts; outer radius 0.45..0.50 transitions into a dark bronze-espresso scleral limbal ring and moist dark orbital socket border (#0b0805) filling the outer corners cleanly.

2. `fish_eye_iris_pelagic_silver_sapphire_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor polar-UV fish iris map centered at exact (512, 512), zero white specular glare spot, zero perspective, offshore pelagic giant iris (bluefin tuna, marlin, yellowtail, skipjack): center radius 0.00..0.20 is an abyssal obsidian-black pupil rimmed by an icy cyan-platinum metallic collarette at radius 0.20..0.22; iris stroma from radius 0.22..0.45 combines brushed mirror-like silver-chrome guanine crystal plates with deep abyssal sapphire-blue and midnight-indigo radial fiber striations; outer radius 0.45..0.50 tapers into a steely charcoal-navy limbal ring and dark marine slate socket margin (#06090e) in the corners.

3. `fish_eye_iris_predator_emerald_amber_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor polar-UV fish iris map centered at exact (512, 512), zero white specular glare spot, zero perspective, freshwater and coastal ambush predator iris (largemouth bass, mandarin fish, northern pike, walleye, grouper): center radius 0.00..0.19 is a sharp anterior-pointed jet-black predatory pupil with a fiery molten-amber inner ring at radius 0.19..0.22; iris stroma from radius 0.22..0.45 blends luminous emerald-jade sheen, warm honey-bronze radial muscle fibers, and scattered dark olive-brown leopard-like pigment flecks; outer radius 0.45..0.50 darkens into a mossy-ebony limbal ring and deep umber socket edge (#090805) in the corners.

4. `fish_head_operculum_sensory_pores_normal_map_slimshi.png` (1024x1024)
Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching the 1024x1024 fish cranial plate and operculum UV layout: left zone U=0.0..0.12 encodes the stepped free posterior gill-cover lip and 4 curved ventral branchiostegal ray ridges near bottom V=0.0..0.22; middle zone U=0.12..0.68 encodes fine fan-shaped radial bony opercle striations, subtle growth-line terraces, and smooth rounded cheek curvature; right zone U=0.68..1.0 encodes a crisp raised crescent preopercle suture ridge, infraorbital and supraorbital lateral-line sensory canal lines punctuated by discrete tiny concave neuromast pore pits, and delicate wet cranial skin micro-grain.
```

---

### Pack 20 · `fida_3d_pack20_hook_snell_knot_micro_3d_4_slimshi.zip`

挂载目标：`js_slimshi/tackle_slimshi.js` -> `hookMesh()` / `trebleHook()`、`js_slimshi/seagear_slimshi.js` -> `circleHook()`（`hookGeo` 钩条与 `snellGeo` 绑钩缠线柱面）及 `js_slimshi/gearpreview3d_slimshi.js` -> `buildHookObject()`。  
贴图通道与 UV 规范：第 1、2 张（`1024x512`）对齐 `TubeGeometry` 钩条 UV（`U=0..1` 沿钩柄->扁平锻打钩弯->微倒刺->鹰嘴针尖，`V=0..1` 绕钩条圆周无缝包裹）；第 3、4 张（`1024x512`）对齐 `snellGeo` 旋转体（`U=0..1` 绕钩柄圆周水平无缝缠绕，`V=0..1` 沿轴向跨越 10 圈绑线与滴胶坡口）。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack20_hook_snell_knot_micro_3d_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral terminal-tackle, metallurgy, and 3D PBR material language.
- Items 1 and 3 are 100% flat orthographic delighted PBR BaseColor cylindrical UV maps, zero perspective, zero harsh studio glare bars, zero text/logos/watermarks.
- Items 2 and 4 are Strict tangent-space normal maps, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting.
- Do NOT render a curved 2D picture of a hook; unwrap strictly into flat rectangular cylindrical UV strips!
- Validate exact pixel sizes (1024x512) with Python and save using the exact filenames below.

1. `hook_forged_gold_platinum_wire_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV map, edge-to-edge full bleed, zero white glare bar, zero perspective, vertically seamless across V=0..1 around wire circumference, high-carbon cold-forged tournament fish-hook wire metal surface: left-to-middle U=0.0..0.72 features rich electroplated 24K champagne-gold and satin titanium-nitride metallic grain with ultra-fine longitudinal wire-drawing micro-striations and subtle cold-forged flat-side burnish bands along V=0.20..0.30 and V=0.70..0.80; right zone U=0.72..1.0 transitions smoothly into surgical mirror-honed platinum-silver point metal for chemically sharpened needle penetration.

2. `hook_forged_flatbend_microbarb_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, vertically seamless across V=0..1 around hook-wire circumference: shank zone U=0.0..0.24 encodes ultra-fine longitudinal wire-draw micro-grooves and 3 tiny anti-slip bait-holder knurl nicks; bend zone U=0.24..0.76 encodes crisp cold-forged lateral flat-press bevel facets along V=0.25 and V=0.75 that reinforce the hook bend; point zone U=0.76..1.0 encodes a sharp undercut micro-barb chisel crease at U=0.84 and three-sided triangulation needle-hone facets tapering cleanly to U=1.0.

3. `tackle_snell_knot_crimson_gold_whip_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV wrap, edge-to-edge full bleed, zero white glare bar, zero perspective, horizontally tileable/seamless across U=0..1 around the hook shank, artisan hand-whipped snell-knot silk thread binding under crystal UV resin: top and bottom margins (V=0.00..0.08 and V=0.92..1.00) feature translucent amber-clear cured epoxy meniscus ramps fading cleanly into dark gunmetal-gold border collars; V=0.08..0.20 and V=0.80..0.92 feature 2 tightly wound 24K metallic gold thread turns; central body V=0.20..0.80 shows 10 razor-neat parallel horizontal coils of saturated lacquer-crimson braided silk snell thread with individual twisted silk micro-fibers and a subtle diagonal tucked leader-line ridge running under the coils near U=0.50.

4. `tackle_snell_knot_whip_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, horizontally seamless across U=0..1 around cylinder circumference, matching `tackle_snell_knot_crimson_gold_whip_uv_slimshi.png`: V=0.00..0.08 and V=0.92..1.00 encode smooth convex epoxy meniscus transition ramps; V=0.08..0.92 encodes 14 crisp parallel horizontal rounded coil ridges of tightly tensioned snell-whipping thread, fine diagonal 3-ply silk twist micro-texture along each turn, and a subtle underlying vertical monofilament tag-end bulge along U=0.50 locked beneath the coils.
```

---

### Pack 21 · `fida_3d_pack21_terminal_swivel_leadsheet_bean_4_slimshi.zip`

挂载目标：`js_slimshi/tackle_slimshi.js` -> `barrelSwivel()` 八字环、`splitShot()` 铅皮座卷铅柱体、`createFloat()` 橄榄形太空豆（`beadMat`），以及 `js_slimshi/seagear_slimshi.js` -> `liveRig()` 转环与防撞护结豆。  
贴图通道与 UV 规范：4 张均为 `1024x512` 柱面/球面等距展开（`U=0..1` 水平绕圆周无缝闭合，`V=0..1` 沿零件上下轴向从底端卡箍/穿线孔过渡至顶端）。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack21_terminal_swivel_leadsheet_bean_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral fishing-rig hardware, metallurgy, silicone elastomer, and 3D PBR material language.
- Items 1, 2, and 3 are 100% flat orthographic delighted PBR BaseColor cylindrical/equirectangular UV maps, edge-to-edge full bleed, zero white glare bar, zero perspective, horizontally seamless across U=0..1, zero text/logos/watermarks.
- Item 4 is a Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), horizontally seamless across U=0..1, zero albedo color, zero shadows, zero photographic lighting.
- Validate exact pixel sizes (1024x512) with Python and save using the exact filenames below.

1. `tackle_barrel_swivel_brass_stainless_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV map, edge-to-edge full bleed, horizontally seamless across U=0..1, precision high-speed rolling barrel swivel surface: top and bottom bands (V=0.00..0.18 and V=0.82..1.00) are mirror-polished 316 stainless steel swivel-stem and eye-ring metal; upper and lower chamfered shoulders (V=0.18..0.34 and V=0.66..0.82) are dark gunmetal-nickel machined bearing cups with fine lathe-turned concentric micro-lines; central barrel waist (V=0.34..0.66) is satin naval-brass and champagne-bronze alloy separated by two crisp dark recessed rotational crimp grooves at V=0.35 and V=0.65.

2. `tackle_sinker_rolled_copper_leadsheet_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV map, edge-to-edge full bleed, horizontally seamless across U=0..1, Herabuna / Tai-fishing rolled lead-and-copper sinker sheet wrapped onto a spindle seat (铅皮座与铅皮卷纹理): top and bottom collars (V=0.00..0.11 and V=0.89..1.00) are matte obsidian POM engineering plastic with thin burnished copper retaining rings; central body (V=0.11..0.89) is a tightly hand-rolled soft matte pewter-lead and muted antique-copper alloy ribbon showing subtle cold-rolled metallic satin grain, faint horizontal weight-calibration score lines, and a crisp vertical outer-wrap cut lap edge running cleanly down U=0.62 where the rolled sheet terminates.

3. `tackle_spacebean_translucent_silicone_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor equirectangular UV map, edge-to-edge full bleed, horizontally seamless across U=0..1, olive-shaped translucent tournament silicone space-bean stopper (橄榄形半透明硅胶太空豆): polar tips (V=0.00..0.10 and V=0.90..1.00) show dark recessed central line-bore apertures rimmed by a vivid high-visibility ruby-vermilion silicone indicator band at the upper tip (V=0.78..0.90); main body (V=0.10..0.78) is jewel-like semi-translucent amber-honey and chartreuse-jade virgin silicone elastomer with soft subsurface depth, microscopic mould-parting ring at V=0.50, and a subtle darker axial core shadow suggesting the tight internal main-line channel.

4. `tackle_terminal_rig_swivel_leadsheet_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), horizontally seamless across U=0..1, zero albedo color, zero shadows, zero photographic lighting, precision normal map for cylindrical sinker-sheet wraps and barrel swivels: top and bottom zones (V=0.00..0.12 and V=0.88..1.00) encode stepped retaining-collar lips and fine anti-slip axial knurl flutes; central zone (V=0.12..0.88) encodes fine circumferential lathe/rolling micro-grooves, two recessed horizontal calibration rings at V=0.35 and V=0.65, a sharp vertical stepped sheet-overlap cliff at U=0.62 with subtle sheared foil-edge bevel, and microscopic cold-rolled metal peen relief.
```

---

### Pack 22 · `fida_3d_pack22_fishing_line_weave_refraction_4_slimshi.zip`

挂载目标：`js_slimshi/reels_slimshi.js` -> `peSpoolMat()` 线杯缠线、`js_slimshi/gearpreview3d_slimshi.js` -> `buildLineSpoolDisplay()` 主/子线展示管体、`js_slimshi/seagear_slimshi.js` -> `fcStub` 碳素前导线与 `js_slimshi/tackle2_slimshi.js` -> `tubeLine()`。  
贴图通道与 UV 规范：4 张均为 `1024x512` 四向无缝平铺贴图（线体长轴沿水平 `U` 方向展开，直接匹配 `TubeGeometry` 与 `LatheGeometry` `repeat: [N, 1]`；若挂载 `CylinderGeometry` 仅需 `rotation: Math.PI / 2` 即可沿 `V` 无缝延伸）。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack22_fishing_line_weave_refraction_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral synthetic-fiber, polymer-optics, and 3D PBR material language.
- ALL 4 images MUST be 100% 4-way seamless tileable across both horizontal (U=0..1) and vertical (V=0..1) edges, with the longitudinal axis of the fishing line running strictly horizontally along U (left-to-right).
- Zero perspective, zero background, zero coiled spool silhouette — the entire 1024x512 frame is the unwrapped cylindrical surface of the fishing line itself!
- Validate exact pixel sizes (1024x512) with Python and save using the exact filenames below.

1. `line_pe12_braided_helical_weave_albedo_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV map, 4-way seamless tileable across U and V, zero white glare bar, zero perspective, ultra-dense 12-strand braided UHMWPE fishing line micro-weave (neutral pearl-silver and platinum-white base so real-time 5-color meter tinting multiplies cleanly): tightly interlocked 45-degree diamond-helical carrier bundles running left-to-right along U, each carrier composed of ultra-fine silky parallel synthetic micro-filaments with crisp subtle self-occlusion darkening in the inter-strand crossover valleys and smooth silicone-coated crown sheen on the raised plait knuckles.

2. `line_pe12_braided_helical_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, 4-way seamless tileable across U and V, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching `line_pe12_braided_helical_weave_albedo_slimshi.png`: high-precision 3D relief of a 12-carrier diamond-helical braided PE line running horizontally along U, showing rounded alternating over-under strand crowns, crisp helical crossover saddle pockets, and microscopic parallel filament twist striations inside every carrier bundle, engineered for razor-sharp close-up grazing highlights on 3D spools and line tubes.

3. `line_fluorocarbon_wet_waterbead_roughness_slimshi.png` (1024x512)
100% flat orthographic linear non-color greyscale PBR RoughnessMap (0=mirror smooth black, 255=matte white), 4-way seamless tileable across U and V, zero perspective, zero RGB color tint, wet fluorocarbon and nylon monofilament surface micro-roughness strip running horizontally along U: base extruded fluorocarbon polymer surface is ultra-glossy dark charcoal (#141414, roughness ~0.08) with faint microscopic longitudinal die-draw streaks (#1E1E1E), scattered with crisp clung spherical micro-water-droplet lenses (#040404 mirror-wet centers surrounded by thin #3A3A3A capillary surface-tension meniscus rings) and tiny misty condensation micro-beads.

4. `line_fluorocarbon_waterbead_meniscus_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, 4-way seamless tileable across U and V, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching `line_fluorocarbon_wet_waterbead_roughness_slimshi.png`: ultra-smooth extruded monofilament cylinder surface running horizontally along U, embossed with crisp convex hemispherical micro-water droplets of varied sub-millimeter sizes clinging to the wet line, delicate concave capillary meniscus collars around each droplet base, and barely perceptible longitudinal polymer extrusion lines.
```

---

### Pack 23 · `fida_3d_pack23_rod_guide_joint_bail_3d_4_slimshi.zip`

挂载目标：`js_slimshi/rod_slimshi.js` -> `guide()` 导环脚绑线滴胶与 SiC 瓷环（`ROD_MAT.wrap` / `ROD_MAT.insert`）、手竿节口 `jointParts` 防抱死金属环与玉口涂装，以及 `js_slimshi/reels_slimshi.js` -> `spinningReel` 钛合金过线轮（`roller`）与飞轮臂（`rotor`）。  
贴图通道与 UV 规范：4 张均为 `1024x512` 柱面水平无缝展开（`U=0..1` 绕竿身/瓷环/过线轮圆周无缝闭合，`V=0..1` 沿零件轴向分区，无需额外旋转即可直挂 `LatheGeometry` 与 `CylinderGeometry`）。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack23_rod_guide_joint_bail_3d_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral custom rod-building, precision reel engineering, ceramic/metallurgy, and 3D PBR material language.
- Items 1, 3, and 4 are 100% flat orthographic delighted PBR BaseColor cylindrical UV maps, edge-to-edge full bleed, horizontally seamless across U=0..1, zero harsh white glare bars, zero perspective, zero text/logos/watermarks.
- Item 2 is a Strict tangent-space normal map, edge-to-edge full bleed, horizontally seamless across U=0..1, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting.
- Validate exact pixel sizes (1024x512) with Python and save using the exact filenames below.

1. `rod_guide_whipping_epoxy_sic_atlas_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV atlas, edge-to-edge full bleed, horizontally seamless across U=0..1, custom rod-guide foot whipping and SiC ceramic insert sheet: lower zone V=0.00..0.68 shows a high-build crystal-clear epoxy wrap over deep burgundy-obsidian silk whipping threads with crisp double 24K gold and platinum metallic trim-thread inlays at V=0.07..0.15 and V=0.55..0.63, plus a subtle metallic titanium guide-foot tang silhouette visible beneath the glossy resin along U=0.45..0.55; upper zone V=0.68..1.00 shows a mirror-lapped dark gunmetal-iridescent Silicon Carbide (SiC) ceramic ring band (V=0.68..0.86) and satin-brushed titanium guide-frame alloy (V=0.86..1.00).

2. `rod_guide_whipping_epoxy_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, horizontally seamless across U=0..1, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching `rod_guide_whipping_epoxy_sic_atlas_slimshi.png`: lower zone V=0.00..0.68 encodes smooth curved epoxy meniscus ramps at V=0.00..0.06 and V=0.62..0.68, 36 ultra-fine parallel horizontal silk whipping thread micro-ridges, slightly proud double metallic trim-wire bands, and a gentle underlying guide-foot spine taper along U=0.45..0.55; upper zone V=0.68..1.00 encodes a glass-smooth convex toroidal SiC ceramic profile and crisp bevelled titanium ring seating groove at V=0.86.

3. `rod_pole_joint_antilock_tamakuchi_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical UV strip, edge-to-edge full bleed, horizontally seamless across U=0..1, telescopic Herabuna / Tai-pole section mouth reinforcement and CNC anti-lock ring (竿节玉口涂装与防抱死金属环): lower zone V=0.00..0.44 shows ultra-fine 1K woven carbon-fiber reinforcement cloth under deep urushi gloss coat; middle zone V=0.44..0.70 features traditional artisan crimson-vermilion and antique-gold speckled urushi `Tamakuchi` mouth-binding bands bordered by razor-thin gold pinstripes; upper rim V=0.70..1.00 is a precision CNC-turned champagne-titanium metallic anti-lock collar with 4 crisp circumferential micro-grooves engineered to prevent wet section seizure.

4. `reel_titanium_bail_roller_rotor_uv_slimshi.png` (1024x512)
100% flat orthographic delighted PBR BaseColor cylindrical and surface UV sheet, edge-to-edge full bleed, horizontally seamless across U=0..1, flagship spinning-reel bail-roller and rotor-arm micro-hardware: lower zone V=0.00..0.48 is a mirror-machined golden-champagne Titanium Nitride (TiN) PVD-coated line-roller cylinder featuring a smooth central V-shaped line-guiding groove around V=0.24, fine micro-bearing seal seams at V=0.06 and V=0.42, and chrome end-collars; upper zone V=0.48..1.00 is a sculpted satin-anodized dark gunmetal-magnesium rotor arm and teardrop bail-cam surface accented by a precision champagne-gold chamfered bevel line at V=0.54 and subtle woven-carbon weight-relief recess texture.
```

---

### Pack 24 · `fida_3d_pack24_reel_precision_micro_parts_4_slimshi.zip`

挂载目标：`js_slimshi/reels_slimshi.js` -> `spinningReel` / `baitcaster` 线杯唇口（`spoolG`）、磁力/张力微调刻度旋钮（`dial` / `cc` / `dk`）、碳纤泄力垫片（`M.carbonDrag()`）及摇臂铆钉螺丝与T型排线器细节。  
贴图通道与 UV 规范：第 1 张（`1024x512`）为绕线杯圆周无缝闭合的唇口微槽法线；第 2、3 张（`1024x1024`）为极坐标中心 `(0.5, 0.5)` 对齐的旋钮刻度环颜色+法线对；第 4 张（`1024x1024`）为 2×2 象限精密小零件 UV 图集。

```text
Please generate the following 4 PNG files and package them into a SINGLE zip archive named `fida_3d_pack24_reel_precision_micro_parts_4_slimshi.zip`.

GLOBAL RULES:
- Use only neutral CNC-machining, horology-grade reel mechanics, carbon-composite, and 3D PBR material language.
- Zero letters, zero words, zero brand marks, zero numbers — use ONLY pure geometric radial graduation tick marks on dials!
- Items 2 and 4 are 100% flat orthographic delighted PBR BaseColor UV maps, zero harsh white glare bars, zero perspective.
- Items 1 and 3 are Strict tangent-space normal maps, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting.
- Validate exact pixel sizes with Python and save using the exact filenames below.

1. `reel_spool_lip_stepped_grooves_normal_map_slimshi.png` (1024x512)
Strict tangent-space normal map, edge-to-edge full bleed, horizontally seamless across U=0..1 around spool circumference, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, CNC-machined spinning and baitcasting spool lip and skirt micro-topography: upper zone V=0.00..0.36 encodes precision-lathed concentric micro-stepped propulsion lip anti-friction grooves and a clean chamfered bevel step at V=0.36; middle zone V=0.36..0.54 encodes ultra-fine circumferential diamond-turned arbor machining lines; lower skirt zone V=0.54..1.00 encodes a repeating rhythmic row of 12 beveled vertical lightening flutes, recessed balance-pocket chamfers, and a crisp line-keeper clip notch.

2. `reel_drag_dial_knurl_ticks_uv_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor polar-UV map centered at exact (512, 512), zero letters/numbers/text, zero white glare bar, zero perspective, flagship reel magnetic-brake dial and cast-control tension cap face (精密微调旋钮与激光刻度环): center radius 0.00..0.24 is a champagne-gold TiN chamfered hex-socket hub surrounded by a dark nitrile O-ring seal at radius 0.24..0.28; middle stepped bezel from radius 0.28..0.64 is satin gunmetal-titanium anodized aluminum featuring 24 razor-sharp laser-engraved radial graduation tick marks (6 longer gold major ticks and 18 crisp silver minor ticks, pure geometric lines only with zero text); outer rim from radius 0.64..0.96 is a precision-machined champagne-gold and gunmetal diamond-knurled grip band, set on clean dark gunmetal (#1e2228) outer corners.

3. `reel_drag_dial_knurl_ticks_normal_map_slimshi.png` (1024x1024)
Strict tangent-space normal map centered at exact (512, 512), edge-to-edge full bleed, neutral base #8080FF (RGB 128,128,255), zero albedo color, zero shadows, zero photographic lighting, matching `reel_drag_dial_knurl_ticks_uv_slimshi.png`: center radius 0.00..0.28 encodes a recessed chamfered 6-point hex socket and rounded rubber O-ring channel; middle bezel radius 0.28..0.64 encodes stepped concentric lathe bevels and 24 crisp recessed radial laser-engraved tick grooves; outer rim radius 0.64..0.96 encodes high-precision radial diamond-knurl pyramids and 36 crisp outer edge clicker-grip flutes.

4. `reel_carbon_drag_washer_rivet_atlas_slimshi.png` (1024x1024)
100% flat orthographic delighted PBR BaseColor 2x2 quadrant precision reel micro-hardware UV atlas, edge-to-edge full bleed, zero white glare bar, zero perspective, zero text/logos:
- Top-Left Quadrant (X=0..512, Y=0..512): polar annular woven carbon-matrix drag washer disc centered at (256, 256), dark graphitic cross-weave carbon fiber with a satin drag-grease burnished circular friction track and clean punched center bore.
- Top-Right Quadrant (X=512..1024, Y=0..512): polar CNC-machined handle-knob locking rivet and end-cap centered at (768, 256), two-tone champagne-gold and crimson anodized aluminum with twin opposing pin-spanner micro-holes and concentric lathe grain.
- Bottom-Left Quadrant (X=0..512, Y=512..1024): horizontal seamless cylindrical strip of a baitcaster diamond-cut stainless worm-shaft cross-helical groove track paired with a dark mirror-SiC level-wind guide ring band.
- Bottom-Right Quadrant (X=512..1024, Y=512..1024): polar stainless-steel micro-ball-bearing shielded raceway and radially serrated star-drag clicker ratchet ring centered at (768, 768).
```
