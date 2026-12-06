# 《Fida 钓场》AI 生图素材增强清单（可直接复制 Prompt）

生成后的图片请统一放到仓库目录下的：
`fida/assets_slimshi/custom_slimshi/`（若文件夹不存在新建即可，按下方指定文件名保存，支持 `.png` 或 `.webp`）。
我们会在引擎中预留自动检测挂载逻辑：**只要对应文件存在，游戏会自动加载替换程序化贴图；不存在则保持内置程序化贴图，绝不报错**。

---

## 一、无缝 PBR 材质贴图（最能提升微距建模质感，建议开启 Seamless / Tileable 无缝平铺）

### 1. 鱼竿 3K 斜纹碳纤维编织纹理
- **保存文件名**：`assets_slimshi/custom_slimshi/carbon_3k_twill_slimshi.png`
- **建议比例/分辨率**：`1:1`（`1024×1024`）
- **Prompt**：
  > Seamless tileable macro texture of high-modulus 3K 2x2 twill weave carbon fiber fishing rod blank under glossy clear epoxy resin coat, subtle graphite fiber strands catching soft specular light, dark charcoal black, ultra-sharp micro detail, orthographic top-down flat material texture, no perspective distortion, PBR albedo map --tile

### 2. 天然软木握把微孔纹理（飞蝇竿 / 路亚竿握把）
- **保存文件名**：`assets_slimshi/custom_slimshi/cork_grip_slimshi.png`
- **建议比例/分辨率**：`1:1`（`1024×1024`）
- **Prompt**：
  > Seamless tileable macro texture of AAA-grade Portuguese natural cork fishing rod handle surface, warm honey-tan cork with fine organic dark lenticel pores and subtle lathe-turned horizontal grain, matte natural finish, flat orthographic lighting, PBR albedo texture --tile

### 3. 八编 PE 鱼线微距编织纹理（用于线杯缠线层与近景主线）
- **保存文件名**：`assets_slimshi/custom_slimshi/braid_pe8_normal_slimshi.png`
- **建议比例/分辨率**：`1:1`（`512×512`）
- **Prompt**：
  > Seamless tileable grayscale heightmap of tightly braided 8-strand UHMWPE fishing line coiled neatly side by side in parallel horizontal rows on a reel spool, crisp diamond micro-braid pattern on each strand, clean neutral height contrast, top-down orthographic macro --tile

### 4. 岸边潮湿青苔礁石纹理（溪流 / 矶钓 / 水库岸际）
- **保存文件名**：`assets_slimshi/custom_slimshi/wet_moss_rock_slimshi.png`
- **建议比例/分辨率**：`1:1`（`1024×1024`）
- **Prompt**：
  > Seamless tileable PBR albedo texture of wet dark granite shoreline rock with patches of damp emerald green velvet moss and water seepage sheen in crevices, overcast natural daylight without harsh directional shadows, photorealistic AAA game environment texture --tile

### 5. 旧化栈桥防腐木板纹理（野塘钓台 / 渔港码头）
- **保存文件名**：`assets_slimshi/custom_slimshi/weathered_dock_wood_slimshi.png`
- **建议比例/分辨率**：`1:1`（`1024×1024`）
- **Prompt**：
  > Seamless tileable texture of weathered silver-brown cedar dock planks, aged wood grain, subtle water stains, sunken brass nail heads, damp sheen along plank seams, orthographic top-down flat lighting, photorealistic PBR game texture --tile

---

## 二、UI 与标题主视觉 / 钓场明信片插画

### 6. 游戏主标题背景横幅（写实电影级晨雾垂钓氛围）
- **保存文件名**：`assets_slimshi/custom_slimshi/title_hero_slimshi.png`
- **建议比例/分辨率**：`16:9`（`1920×1080` 或 `2560×1440`）
- **Prompt**：
  > First-person cinematic view of a tranquil misty mountain reservoir at golden dawn, golden morning fog drifting over glassy dark emerald water, a sleek carbon-fiber fishing rod resting over a weathered wooden pier in the lower right foreground, a red-tipped slender float softly glowing in calm ripples, distant pine-covered hills and warm sunrise rays, Unreal Engine 5 photorealistic nature photography, 35mm lens, shallow depth of field, no text, no watermark

### 7. 远洋海钓钓点卡片图（深蓝涌浪与海鸟饵球）
- **保存文件名**：`assets_slimshi/custom_slimshi/spot_harbor_slimshi.png`
- **建议比例/分辨率**：`16:9`（`1280×720`）
- **Prompt**：
  > Photorealistic offshore sportfishing view from the cockpit of a white sportfisher boat over deep cobalt-blue Kuroshio ocean swells, seagulls diving into a boiling baitball with white spray in the mid-distance, crisp sunlight glinting on ocean waves, dramatic cumulus clouds on the horizon, cinematic 3A game environment art, no text

### 8. 高山清溪飞蝇钓点卡片图
- **保存文件名**：`assets_slimshi/custom_slimshi/spot_stream_slimshi.png`
- **建议比例/分辨率**：`16:9`（`1280×720`）
- **Prompt**：
  > Crystal-clear alpine trout stream rushing over smooth colorful river cobbles, dappled sunlight filtering through lush autumn-green birch and maple canopy, gentle eddies and white foam riffles, mossy boulders along the bank, photorealistic nature photography, no people, no text

---

## 三、厨房料理青花瓷 / 手工粗陶釉面贴图（可选）

### 9. 手绘青花瓷鱼盘中心纹样（清蒸 / 红烧大盘）
- **保存文件名**：`assets_slimshi/custom_slimshi/plate_qinghua_slimshi.png`
- **建议比例/分辨率**：`1:1`（`1024×1024`）
- **Prompt**：
  > Top-down orthographic flat texture of a traditional Jingdezhen white porcelain round plate glaze with delicate cobalt-blue hand-painted wave and lotus rim border, pure clean warm white center, glossy ceramic glaze, symmetrical centered circle filling the frame, no shadows, no background
