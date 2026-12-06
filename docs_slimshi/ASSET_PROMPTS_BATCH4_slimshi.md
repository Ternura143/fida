# 《Fida 钓场》Batch 4 终极精修贴图清单（高几何精度 GPT 专用 Prompt）

> 全部生成后打包发我（或放入 `fida/assets_slimshi/custom_slimshi/`），所有模块已预留对应文件名自动挂载钩子。每条 Prompt 均明确限定了正交投影角度、光照均匀度、材质比例尺与无边框约束，确保一步到位。

---

## 一、3D 沙盘大地图与水族馆/水底生态贴图

### 1. 3D 立体山海沙盘大地图顶视地表贴图（`16:9` 横图，用于 `map3d_slimshi.js` 3D 地形网格）
- **文件名**：`map_3d_relief_albedo_slimshi.png`
- **Prompt**：
  > Wide 16:9 strictly top-down 90-degree nadir orthographic satellite-style painted terrain albedo map of a fictional East Asian river-to-ocean basin: in the top-left corner are snow-capped alpine mountains and a frozen blue glacial lake; flowing diagonally toward the center is a forested green mountain valley stream feeding a large emerald mountain reservoir and a lush Jiangnan plain crisscrossed by narrow willow-lined canals and a traditional courtyard pond; on the right third of the frame, rocky basalt coastal cliffs meet a turquoise nearshore reef shelf that drops off into deep cobalt-navy open ocean on the far right edge. Soft overhead ambient lighting with minimal cast shadows, rich natural colors, crisp painterly AAA strategy-game world map texture (Civilization VI / Total War Three Kingdoms terrain style), edge-to-edge full bleed, zero text, zero labels, zero compass rose, zero border

### 2. 水族馆天野尚风格深景沉木青龙石后景板（`16:9` 横图，用于室内大鱼缸后壁景深）
- **文件名**：`aquarium_rock_root_bg_slimshi.png`
- **Prompt**：
  > Wide 16:9 front-facing underwater nature-aquarium background composition inspired by Takashi Amano: dark striated grey Seiryu stones and gnarled dark-mahogany Malaysian driftwood roots rising from left and right with lush dark-green Java fern and Anubias moss tucked into rock crevices, deep shadowed underwater recesses in the back creating dramatic 3D depth, soft caustic sunbeams filtering down through deep teal-black water at the top, NO fish in the image, edge-to-edge full bleed, no glass frame, no text, no border

### 3. 清澈溪流与水族馆水底圆砾河砂无缝贴图（`1:1` 方图）
- **文件名**：`riverbed_pebbles_sand_slimshi.png`
- **Prompt**：
  > Square 1:1 edge-to-edge full-bleed strictly top-down orthographic PBR albedo scan of a natural riverbed substrate: smooth water-worn rounded river pebbles (1cm to 4cm scale in warm grey, ochre, slate blue, and russet) partially nestled in fine golden-tan creek sand with tiny flecks of dark wet organic silt, uniform shadowless diffuse lighting, continuous unbroken pattern right to all four edges, zero water ripples on top, zero border, zero vignette

---

## 二、复杂渔具微距结构贴图（飞蝇轮、名木轮座）

### 4. CNC 镂空大线杯飞蝇轮正面机械圆盘贴图（`1:1` 方图，纯黑底居中圆盘，完美贴合 3D 轮盘）
- **文件名**：`fly_reel_perforated_face_slimshi.png`
- **Prompt**：
  > Square 1:1 strictly orthographic front-on technical product texture of a circular precision CNC-machined large-arbor trout fly-fishing reel spool face, perfectly centered and inscribed to touch the four midpoints of the square frame on a solid pure black (#000000) corner background: matte bronze-gunmetal anodized aluminum rim and 6 curved radial spokes with chamfered champagne-gold weight-reduction cutouts, a knurled central drag cap in the exact center, and pale ivory fly-line backing faintly visible behind the perforated cutouts, symmetrical studio rim lighting, razor-sharp mechanical detail, no rod attached, no text

### 5. 高端路亚/飞蝇竿稳定化花梨木树瘤轮座贴图（`1:1` 方图，无缝木纹）
- **文件名**：`wood_burl_reelseat_slimshi.png`
- **Prompt**：
  > Square 1:1 edge-to-edge full-bleed flat orthographic macro material scan of polished stabilized Amboyna rosewood burl used on custom Japanese trout fishing rod reel seats: rich swirling amber, deep crimson, and dark walnut burl eyes under a mirror-smooth clear lacquer finish, uniform diffused lighting without harsh specular hotspots, continuous pattern to all four edges, zero border, zero vignette

---

## 三、厨房料理台、庭院宴席与宋韵青瓷碗釉贴图

### 6. 厨房案台与后院宴席桧木/胡桃木拼接桌面贴图（`1:1` 方图）
- **文件名**：`kitchen_wood_counter_slimshi.png`
- **Prompt**：
  > Square 1:1 edge-to-edge full-bleed flat top-down orthographic PBR albedo scan of a clean Japanese hinoki cypress and warm walnut butcher-block countertop: wide horizontal solid timber planks with fine straight wood grain, warm honey-amber satin oil finish, subtle natural wood tone variation between planks, uniform flat studio lighting, continuous pattern across all four edges, zero stains, zero props, zero border

### 7. 龙泉青瓷开片冰裂纹汤碗釉面贴图（`1:1` 方图，用于奶白鱼汤与大碗炖菜内壁）
- **文件名**：`ceramic_soup_bowl_glaze_slimshi.png`
- **Prompt**：
  > Square 1:1 edge-to-edge full-bleed flat top-down orthographic macro scan of traditional Chinese Song-dynasty Longquan celadon porcelain glaze: luminous translucent pale jade-green ceramic glaze with a delicate network of fine golden-grey ice-crackle crazing lines (Ge-ware style crackle), subtle pooling of deeper celadon green, soft uniform lighting, fills entire square frame with zero bowl rim shadow, zero border, zero vignette

### 8. 千岛水库晚霞群岛远景环幕层（`16:9` 横图，用于傍晚/黄昏时段水面远景）
- **文件名**：`backdrop_sunset_lake_islands_slimshi.png`
- **Prompt**：
  > Wide 16:9 panoramic distant horizon vista across a vast calm Chinese mountain reservoir at warm dusk (Thousand Island Lake style): multiple layered dark pine-covered islands and mist-veiled peninsulas receding into golden-amber and soft violet evening haze along the water horizon, warm sunset glow reflecting on distant mist, no close foreground objects or shore, cinematic Unreal Engine 5 atmosphere, no text, no border
