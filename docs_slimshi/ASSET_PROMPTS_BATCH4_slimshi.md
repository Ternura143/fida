# 《Fida 钓场》Batch 4 全景与微距大师级贴图包（24 张高几何精度 GPT 专用 Prompt）

> **使用说明**：
> 既然 Credit 充足，我把整个游戏里**所有能通过高精度贴图实现“质的飞跃”的 24 个关键表面**一次性全部梳理出来了（涵盖：**3D 沙盘地形+高度图、全钓场昼夜晨昏远景环幕、水族馆深景、宣纸洒金 UI、飞蝇轮/纺车轮 CNC 金属、花梨木树瘤轮座、沙丁鱼激光拟饵、4 大类真实鱼皮鳞片肌理、梭子蟹甲壳、河床/暗礁水底、手工锤目铁锅与宋代龙泉青瓷釉**）。
> 每条 Prompt 均严格写死了**正交投影角度、构图比例、光照均匀度与无边框约束**。生成后打包成 `.zip` 给我就行，我会自动完成 2 的幂次压缩、双向数学无缝消缝并全量挂载进引擎！

---

## 第一组：3D 沙盘大地图、水族馆深景与全钓场远景环幕（9 张 `16:9` 横图）

### 1. `map_3d_relief_albedo_slimshi.png`（`16:9` — 3D 沙盘大地图顶视山海流域彩绘地表贴图）
> `Wide 16:9 strictly top-down 90-degree nadir orthographic satellite-style painted terrain albedo map of a fictional East Asian river-to-ocean basin: in the top-left corner are snow-capped alpine mountains and a frozen blue glacial lake; flowing diagonally toward the center is a forested green mountain valley stream feeding a large emerald mountain reservoir and a lush Jiangnan plain crisscrossed by narrow willow-lined canals and a traditional courtyard pond; on the right third of the frame, rocky basalt coastal cliffs meet a turquoise nearshore reef shelf that drops off into deep cobalt-navy open ocean on the far right edge. Soft overhead ambient lighting with minimal cast shadows, rich natural colors, crisp painterly AAA strategy-game world map texture (Civilization VI / Total War Three Kingdoms terrain style), edge-to-edge full bleed, zero text, zero labels, zero compass rose, zero border`

### 2. `map_3d_height_bump_slimshi.png`（`16:9` — 3D 沙盘大地图顶视灰度高度图，用于驱动真实山脉隆起与海沟下陷）
> `Wide 16:9 strictly top-down 90-degree nadir orthographic smooth grayscale elevation heightmap of an East Asian river-to-ocean basin matching a mountain-to-sea layout: bright white (#F5F5F5) jagged alpine mountain ridges in the top-left corner with a flat mid-grey mountain lake basin; mid-grey forested foothills and a carved river valley winding diagonally across the center into a smooth dark-grey reservoir basin and low flat delta plain with canal channels; coastal cliff drop-off on the right third descending smoothly into very dark grey nearshore shelf and pure deep black (#080808) abyssal ocean trench on the far right edge. Smooth continuous 16-bit style height gradients without harsh lighting shadows, pure elevation data map, edge-to-edge full bleed, zero text, zero border`

### 3. `aquarium_rock_root_bg_slimshi.png`（`16:9` — 水族馆天野尚风格沉木青龙石水下深景后壁）
> `Wide 16:9 front-facing underwater nature-aquarium background composition inspired by Takashi Amano: dark striated grey Seiryu stones and gnarled dark-mahogany Malaysian driftwood roots rising from left and right with lush dark-green Java fern and Anubias moss tucked into rock crevices, deep shadowed underwater recesses in the back creating dramatic 3D depth, soft caustic sunbeams filtering down through deep teal-black water at the top, NO fish in the image, edge-to-edge full bleed, no glass frame, no text, no border`

### 4. `backdrop_sunset_lake_islands_slimshi.png`（`16:9` — 千岛水库晚霞群岛远景环幕，用于水库/巨物塘傍晚）
> `Wide 16:9 panoramic distant horizon vista across a vast calm Chinese mountain reservoir at warm dusk (Thousand Island Lake style): multiple layered dark pine-covered islands and mist-veiled peninsulas receding into golden-amber and soft violet evening haze along the water horizon, warm sunset glow reflecting on distant mist, no close foreground objects or shore, cinematic Unreal Engine 5 atmosphere, edge-to-edge full bleed, no text, no border`

### 5. `backdrop_jiangnan_watertown_slimshi.png`（`16:9` — 江南烟雨粉墙黛瓦远村柳岸环幕，用于野沟/山庄远景）
> `Wide 16:9 panoramic distant horizon vista across a tranquil Jiangnan Chinese countryside plain in soft morning mist: distant whitewashed village roofs with dark grey tiles nestled among weeping willows, bamboo groves, and arched stone bridges along a misty horizon, soft celadon-green hills fading into pale warm sky behind, poetic painterly photorealism, no close foreground objects, edge-to-edge full bleed, no text, no border`

### 6. `backdrop_autumn_stream_valley_slimshi.png`（`16:9` — 层林尽染红枫白桦峡谷远山环幕，用于高山溪流远景）
> `Wide 16:9 panoramic distant mountain valley horizon in crisp autumn sunlight: layered forested ridges of golden birch, crimson maple, and dark emerald fir rising into misty blue-grey alpine peaks in the distance, soft valley mist hovering in the lower quarter, vibrant natural sunlight, Unreal Engine 5 landscape vista, no close foreground trees or rocks, edge-to-edge full bleed, no text, no border`

### 7. `backdrop_offshore_storm_horizon_slimshi.png`（`16:9` — 远洋黑潮壮阔积云与丁达尔海平线环幕，用于远洋海钓 360° 海天远景）
> `Wide 16:9 seamless-style open ocean horizon panorama: dramatic towering silver-and-gold cumulus clouds over a vast deep cobalt-blue ocean horizon, crepuscular silver sunbeams (Tyndall rays) piercing through cloud gaps onto distant shimmering sea swells, clean straight horizon line in the lower third, zero land, zero boats, photorealistic offshore cinematography, edge-to-edge full bleed, no text, no border`

### 8. `backdrop_moonlit_bamboo_hills_slimshi.png`（`16:9` — 月夜竹海薄雾远山环幕，用于夜钓与邻居鱼塘夜色）
> `Wide 16:9 atmospheric nighttime horizon panorama: soft silver-blue moonlight illuminating mist-wrapped bamboo hills and distant mountain silhouettes under a deep indigo starry night sky, delicate pale ground fog drifting along the lower third, serene nocturnal Chinese landscape aesthetic, no close foreground objects, edge-to-edge full bleed, no text, no border`

### 9. `title_ink_scroll_parchment_slimshi.png`（`16:9` — 古法洒金云龙宣纸微距底纹，升级过秤单、鱼王榜与通行证高定纸感）
> `Wide 16:9 edge-to-edge full-bleed flat orthographic macro scan of museum-grade handmade Chinese Xuan paper (rice paper) subtly flecked with tiny authentic 24k gold leaf flakes and delicate natural mulberry bark fibers, warm ivory-cream tone (#F2E9D5), ultra-subtle organic paper texture with uniform shadowless lighting so dark ink text remains 100% legible on top, zero creases, zero dark stains, zero border, zero vignette`

---

## 第二组：复杂渔具与机械微距结构贴图（5 张 `1:1` 方图）

### 10. `fly_reel_perforated_face_slimshi.png`（`1:1` — CNC 镂空飞蝇轮正面圆盘，纯黑底完美居中内切）
> `Square 1:1 strictly orthographic front-on technical product texture of a circular precision CNC-machined large-arbor trout fly-fishing reel spool face, perfectly centered and inscribed to touch the four midpoints of the square frame on a solid pure black (#000000) corner background: matte bronze-gunmetal anodized aluminum rim and 6 curved radial spokes with chamfered champagne-gold weight-reduction cutouts, a knurled central drag cap in the exact center, and pale ivory fly-line backing faintly visible behind the perforated cutouts, symmetrical studio rim lighting, razor-sharp mechanical detail, no rod attached, no text`

### 11. `spinning_spool_gold_knurl_slimshi.png`（`1:1` — 纺车轮黑金阳极氧化斜切镂空金属线杯裙边展开贴图）
> `Square 1:1 edge-to-edge full-bleed flat cylindrical-unwrap orthographic texture of a flagship Japanese spinning reel aluminum spool skirt (Shimano Stella / Daiwa Exist style): satin dark gunmetal-black anodized metal band featuring two horizontal rows of precision slanted oval CNC weight-relief cutouts bordered by mirror-polished champagne-gold chamfered trim lines and a band of fine diamond knurling, horizontally repeating pattern, uniform studio metallic lighting, zero perspective curvature, zero border`

### 12. `wood_burl_reelseat_slimshi.png`（`1:1` — 稳定化安波那花梨木树瘤高光清漆轮座无缝木纹）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro material scan of polished stabilized Amboyna rosewood burl used on custom Japanese trout fishing rod reel seats: rich swirling amber, deep crimson, and dark walnut burl eyes under a mirror-smooth clear lacquer finish, uniform diffused lighting without harsh specular hotspots, continuous pattern to all four edges, zero border, zero vignette`

### 13. `eva_camo_foam_grip_slimshi.png`（`1:1` — 高密度黑灰微孔拉丝 EVA 防滑路亚/海钓竿握把无缝纹理）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro material scan of high-density matte charcoal-black EVA fishing rod grip foam with subtle dark slate-grey swirled camo marbling and ultra-fine velvety micro-cellular pores, dry non-slip tactile finish, uniform flat lighting, continuous pattern across all four edges, zero border, zero vignette`

### 14. `lure_laser_sardine_flank_slimshi.png`（`1:1` — 日式海水铁板/米诺「沙丁鱼蓝背银腹侧黑斑」激光全息展开涂装）
> `Square 1:1 edge-to-edge full-bleed flat orthographic lure paint-wrap texture of a Japanese saltwater metal jig and minnow baitfish finish (Iwashi / Sardine pattern): top quarter is iridescent metallic Pacific cobalt-blue blending smoothly into a dazzling holographic silver-chrome diamond-scale middle flank marked with a single horizontal row of 5 small natural dark-blue sardine spots, fading into a clean pearlescent white belly at the bottom quarter, uniform studio sheen, horizontally continuous across left and right edges, no fish eye, no lure shape outline, zero border`

---

## 第三组：4 大生物类别真实鱼皮鳞片与甲壳微距贴图（5 张 `1:1` 方图，直驱全鱼种皮肤细节！）

### 15. `skin_trout_speckled_slimshi.png`（`1:1` — 溪流鲑鳟类：橄榄背散落星点黑斑 + 玫瑰粉红彩虹侧带 + 银白腹）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro biological skin texture of a wild rainbow trout flank: top third has olive-green tiny fine scales speckled with crisp small irregular black spots, middle third features a luminous rosy-pink and lavender iridescent lateral stripe, bottom third transitions to wet pearlescent silver-white belly skin, glistening mucus sheen, horizontally continuous across left and right edges, no fins, no head, zero border`

### 16. `skin_bass_pike_olive_slimshi.png`（`1:1` — 淡水掠食鱼类：大口黑鲈/鳜鱼/狗鱼深绿青铜云纹鳞片微距）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro biological skin texture of a trophy predatory freshwater bass and mandarin fish flank: tight overlapping ctenoid scales in mossy dark forest-green and burnished bronze-gold with subtle organic dark olive vermiculation blotches, fading toward a pale cream-gold lower belly, realistic wet scale relief and micro-highlights, horizontally continuous, no fins, zero border`

### 17. `skin_snapper_red_gold_slimshi.png`（`1:1` — 海水红鲷/石斑类：绯红金橙栉鳞点缀荧光天蓝微星斑）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro biological skin texture of a wild red sea bream (Madai) and coral grouper flank: crisp overlapping wet scales transitioning from rich vermilion-rose pink and golden-coral on top to shimmering pearl-pink silver below, scattered with tiny glowing iridescent electric-sky-blue pinpoint spots, realistic wet mucus specular micro-detail, horizontally continuous, no fins, zero border`

### 18. `skin_catfish_eel_mucus_slimshi.png`（`1:1` — 无鳞鱼类：鲶鱼/鳗鱼/黄颡鱼大理石云斑湿滑黏液真皮微距）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro biological skin texture of a scaleless freshwater catfish and river eel: smooth leathery wet skin without scales, mottled dark slate-brown and olive-charcoal organic marble camouflage pattern over a warm ochre-cream undertone, fine skin pores and glossy wet mucus sheen, continuous pattern to all four edges, zero border, zero vignette`

### 19. `crab_carapace_mottled_slimshi.png`（`1:1` — 梭子蟹/甲壳类：青褐钙质颗粒甲壳配天然星点白斑）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro scan of a live swimming blue-brown crab carapace shell surface: hard calcified chitin texture in rich olive-bronze and mottled chestnut brown dotted with natural tiny cream-white stellate speckles and micro-granules, wet glossy marine shell finish, uniform diffused lighting, continuous pattern to all four edges, zero border`

---

## 第四组：水底生态河床与米其林厨房/宴席器皿贴图（5 张 `1:1` 方图）

### 20. `riverbed_pebbles_sand_slimshi.png`（`1:1` — 清澈溪流与水族馆水底圆砾河砂无缝贴图）
> `Square 1:1 edge-to-edge full-bleed strictly top-down orthographic PBR albedo scan of a natural riverbed substrate: smooth water-worn rounded river pebbles (1cm to 4cm scale in warm grey, ochre, slate blue, and russet) partially nestled in fine golden-tan creek sand with tiny flecks of dark wet organic silt, uniform shadowless diffuse lighting, continuous unbroken pattern right to all four edges, zero water ripples on top, zero border, zero vignette`

### 21. `seabed_coral_reef_rock_slimshi.png`（`1:1` — 海岸与近海暗礁水底藤壶钙化藻岩无缝贴图）
> `Square 1:1 edge-to-edge full-bleed strictly top-down orthographic PBR albedo scan of a submerged coastal rocky reef surface: rough dark volcanic reef rock encrusted with patches of pink-purple coralline algae, tiny pale barnacles, sea-worn shell fragments, and olive-brown kelp holdfasts, uniform flat underwater-style diffuse lighting, continuous unbroken pattern across all four edges, zero border, zero vignette`

### 22. `kitchen_wood_counter_slimshi.png`（`1:1` — 厨房案台与后院宴席桧木拼接桌面无缝贴图）
> `Square 1:1 edge-to-edge full-bleed flat top-down orthographic PBR albedo scan of a clean Japanese hinoki cypress and warm walnut butcher-block countertop: wide horizontal solid timber planks with fine straight wood grain, warm honey-amber satin oil finish, subtle natural wood tone variation between planks, uniform flat studio lighting, continuous pattern across all four edges, zero stains, zero props, zero border`

### 23. `ceramic_soup_bowl_glaze_slimshi.png`（`1:1` — 宋韵龙泉青瓷开片冰裂纹汤碗釉面贴图）
> `Square 1:1 edge-to-edge full-bleed flat top-down orthographic macro scan of traditional Chinese Song-dynasty Longquan celadon porcelain glaze: luminous translucent pale jade-green ceramic glaze with a delicate network of fine golden-grey ice-crackle crazing lines (Ge-ware style crackle), subtle pooling of deeper celadon green, soft uniform lighting, fills entire square frame with zero bowl rim shadow, zero border, zero vignette`

### 24. `cast_iron_wok_patina_slimshi.png`（`1:1` — 中式手工千锤锻打熟铁锅油润蓝黑锤目纹金属贴图）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro material scan of a seasoned traditional Chinese hand-hammered carbon-steel wok surface (Zhangqiu iron wok patina): thousands of shallow overlapping circular artisan hammer dimples in dark tempered blue-black and gunmetal steel with a warm seasoned cooking-oil sheen, uniform diffused studio lighting, continuous unbroken pattern to all four edges, zero handle, zero rim, zero border`

---

## 第五组：第一人称拟真手部皮肤与户外垂钓服袖口材质（2 张 `1:1` 方图，配合手部生物力学重构）

### 25. `hand_skin_subsurface_slimshi.png`（`1:1` — 自然健康的户外微晒人手皮肤细纹微距贴图）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro PBR skin albedo scan of healthy East Asian adult back-of-hand skin: warm natural light-tan complexion with ultra-fine triangular skin micro-relief lines (isotropic skin pores and subtle knuckle skin texture), soft subsurface warmth, uniform shadowless studio cross-polarized lighting, zero hair, zero veins, zero fingers outline, continuous seamless skin surface right to all four edges, zero border`

### 26. `outdoor_sleeve_fabric_slimshi.png`（`1:1` — 户外冲锋衣/防晒垂钓服微格防撕裂尼龙袖口面料贴图）
> `Square 1:1 edge-to-edge full-bleed flat orthographic macro fabric scan of technical outdoor Gore-Tex / ripstop angling jacket sleeve material in muted olive-slate grey (#3B4644): crisp fine micro-ripstop grid weave with matte water-repellent finish, uniform flat studio lighting, continuous unbroken fabric weave across all four edges, zero seams, zero zippers, zero border`

