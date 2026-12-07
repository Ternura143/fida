# 《Fida 钓场》Vol.8 终极 3D 表面贴图总表（5 组一键 `.zip` 批量生图指令 · 共 20 张）

> **里程碑总结**：跑完 **Vol.7（24 张）+ Vol.8（20 张）** 后，全游戏将达成 **277 张定制贴图、41/41 物种 100% 独立 3D 鱼皮覆盖**！
>
> **版本定位**：`Vol.8 — Ultimate 100% 3D Species Unwrap, Kitchen Flesh, Kelvin Wake & Critter Surface Pack`  
> **严格准则**：
> 1. **41/41 全物种 3D 皮肤大满贯**：补齐最后 12 种尚未拥有专属 1:1 3D 展开皮肤的核心淡水鱼、婚姻色溪流微物、百斤镇潭巨物、鱿鱼外套膜与远海传奇路亚鱼王，从此告别跨物种共用鱼皮。
> 2. **全部鱼皮贴图统一工业级 UV 展开制式**：所有鱼皮贴图均严格锁定 **`100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024`**，直接契合 3D 鱼身柱状/纺锤体纵向 UV 包覆（`V=1` 背脊 → `V=0.5` 侧线 → `V=0` 腹中线）。
> 3. **覆盖厨房 3D 食材、龙虾硬壳、流体切水白沫与庭院生灵**：补齐 3D 案板晶莹生鱼柳肌节、松鼠桂鱼酥脆金衣、清蒸鱼葱丝豉油表皮、锦绣/波纹龙虾钙化硬壳、纯黑底开尔文切水蕾丝白沫丝带、七彩微色散焦散光网，以及庭院赤柴绒毛与水岸苍鹭正羽贴图。
> 4. **5 组一键复制给 GPT 自动出 `.zip`**：延续 Vol.7 编号顺延为 **Pack G ~ Pack K**（每包 4 张，共 20 张 `1024×1024` `.png`），直接复制各包下方 `text` 代码块发给开启生图与代码解释器的 GPT 即可一次跑完打包下载。

---

## 全 20 张 3D 表面贴图总览与 3D Mesh 挂载速查表

| 序号 | 所属压缩包 | 精确文件名（`*_slimshi.png`） | 推荐像素尺寸 | 贴图制式 | 精确挂载的 3D 生物 / 场景 Mesh |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | `Pack G` | `skin_crucian_wild_gold_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 野生黄金大板鲫（`crucian`）3D 躯干专属黄金圆鳞鱼皮 |
| **02** | `Pack G` | `skin_carp_yellowriver_bronze_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 黄河大鲤鱼（`carp`）3D 躯干专属古铜黑边网纹菱鳞与微橘腹晕皮 |
| **03** | `Pack G` | `skin_culter_mirror_chrome_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 太湖大翘嘴鲌（`culter`）3D 修长刀身专属镜面亮银铬细鳞皮 |
| **04** | `Pack G` | `skin_bighead_marble_mottled_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 水库大花鲢/鳙鱼（`bighead`）3D 躯干专属细密暗银水墨黑金云斑皮 |
| **05** | `Pack H` | `skin_topmouth_nuptial_rainbow_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 婚姻色溪石斑/马口鱼（`topmouth` / `zacco`）3D 躯干粉橙孔雀蓝绿婚姻横斑皮 |
| **06** | `Pack H` | `skin_sharpbelly_silver_flash_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 银白餐条/白条（`sharpbelly`）3D 躯干清透亮银细鳞与翠蓝侧线微光皮 |
| **07** | `Pack H` | `skin_giant_ancient_obsidian_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 百斤深潭镇水巨物 Boss（`giant` / 青鱼王级古鱼）乌金铠甲包浆沧桑擦痕巨鳞皮 |
| **08** | `Pack H` | `skin_squid_chromatophore_mantle_slimshi.png` | `1024 × 1024` | 头足外套膜展开 PBR | 莱氏拟乌贼/鱿鱼（`squid`）3D 锥筒外套膜与肉鳍半透珍珠果冻色素细胞表皮 |
| **09** | `Pack I` | `skin_bluefin_pelagic_indigo_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 太平洋蓝鳍金枪鱼（`bluefin` / `tuna`）午夜群青金属背与银粉流线折纹专属皮 |
| **10** | `Pack I` | `skin_seabass_sevenstar_spotted_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 七星海鲈/花鲈（`seabass`）银青灰背黑色“七星”圆斑渐变雪白银鳞皮 |
| **11** | `Pack I` | `skin_mackerel_emerald_tiger_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 太平洋青花鱼/鲐鱼（`mackerel`）电光翡翠蓝绿虫纹波浪虎斑背与珍珠虹彩腹皮 |
| **12** | `Pack I` | `skin_horsemackerel_scute_lateral_slimshi.png` | `1024 × 1024` | 鱼体侧线展开 PBR | 竹荚鱼 & 沙丁鱼（`horsemackerel` / `sardine`）香槟青金背与侧线锋利骨质棱鳞皮 |
| **13** | `Pack J` | `food_fish_fillet_translucent_myomere_slimshi.png` | `1024 × 1024` | 正交无缝生鲜 PBR | 3D 厨房案板去皮生鱼柳/刺身鱼块模型：晶莹半透玉白肌节纹与樱粉血合肉表面 |
| **14** | `Pack J` | `food_crispy_fried_golden_crust_slimshi.png` | `1024 × 1024` | 正交无缝熟食 PBR | 3D 厨房松鼠桂鱼/香煎脆皮鱼块模型：金黄起泡酥皮淋透亮琥珀糖醋油光表面 |
| **15** | `Pack J` | `food_steamed_fish_scallion_ginger_slimshi.png` | `1024 × 1024` | 正交无缝熟食 PBR | 3D 厨房清蒸大鱼成菜模型：鲜嫩微裂银灰熟鱼皮铺翠绿葱丝红椒丝与豉油汁表面 |
| **16** | `Pack J` | `skin_lobster_crimson_mottled_shell_slimshi.png` | `1024 × 1024` | 正交无缝甲壳 PBR | 3D 龙虾（`lobster`）头胸甲、腹节与触角柄深绯红橙金钙化斑纹光滑硬壳贴图 |
| **17** | `Pack K` | `vfx_wake_seafoam_lace_cutout_slimshi.png` | `1024 × 1024` | 纯黑底 `#000000` 水平无缝带 | 3D 水面开尔文尾迹浪、巨物炸水与鱼线高速切水专用「网状蕾丝白沫气泡带」 |
| **18** | `Pack K` | `vfx_caustics_chromatic_shimmer_slimshi.png` | `1024 × 1024` | 纯黑底 `#000000` 四方无缝网 | 3D 巨型生态水族缸底砂与清澈山溪浅滩水下太阳折射七彩微色散焦散光网叠加层 |
| **19** | `Pack K` | `critter_shiba_sesame_red_fur_slimshi.png` | `1024 × 1024` | 躯干毛流无缝 PBR | 3D 私家山庄/邻家院落柴犬躯干模型：蓬松赤柴金棕橘短绒毛向奶油白腹毛过渡皮 |
| **20** | `Pack K` | `critter_heron_slate_feather_vane_slimshi.png` | `1024 × 1024` | 羽翼叠瓦无缝 PBR | 3D 水岸守钓苍鹭与海港海鸥双翼/背羽模型：清雅灰蓝叠瓦状正羽羽枝纹理贴图 |

> *注：序号 `16` 文件名已规范去除下划线后的多余空格，统一为无空格标准词干 `skin_lobster_crimson_mottled_shell_slimshi.png`，确保 Python 打包与引擎路径加载 100% 零转义隐患。*

---

## Pack G：`fida_vol8_skins_freshwater_a_4.zip`（四大国民淡水主角专属 3D 鱼皮 · 4 张）

### 3D 模型贴合说明
- **设计目标**：水库、邻家鱼塘与江南山庄出镜率最高的四大国民淡水鱼种（黄金板鲫、黄河大鲤、太湖翘嘴、水库胖头鳙鱼）全部换装 1:1 物种级写实展开鱼皮。
- **UV 对齐规范**：顶部 `V=1.0` 对应背脊深色保护色，中部 `V=0.5` 对应水平贯通侧线管孔，底部 `V=0.0` 对应银白/微金/暖橘腹中线；水平 `U` 方向顺着头至尾鳞列方向无缝衔接。

### 一键复制丢给 GPT 指令块（Pack G）

```text
请帮我连续生成以下 4 张「四大国民淡水鱼 3D 模型表面专属展开鱼皮贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素，按精确文件名保存为 PNG，并打包成一个压缩包 `fida_vol8_skins_freshwater_a_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO gills, NO head, NO tail, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero perspective camera angle, zero background, zero vignette, zero text/watermark.
- 绝对不要画出一条鱼的外形轮廓！整张 `1024x1024` 正方形画布从左上角到右下角 100% 面积必须全是展平铺满的鱼体侧身鳞片表皮！

1. 文件名：`skin_crucian_wild_gold_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a wild golden Chinese crucian carp (Carassius auratus, wild golden slab crucian), top dorsal band in deep青灰-olive (bronzed slate-olive green) smoothly grading across a subtle horizontal lateral line of tiny sensory pores into rich warm burnished antique brass-gold and mellow honey-gold large rounded cycloid scales along the mid-flank, transitioning softly at the bottom edge into luminous silvery-ivory belly scales kissed with a warm pale champagne-gold sheen, crisp concentric scale growth rings under moist clear natural fish mucus, uniform flat studio lighting.

2. 文件名：`skin_carp_yellowriver_bronze_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of an authentic wild Yellow River common carp (Cyprinus carpio haematopterus), heavy armor-like large imbricated diamond-rhomboid cycloid scales in rich burnished antique bronze-gold and warm copper-ochre, every single large scale framed by a distinct dark charcoal-brown reticulated net-pattern posterior rim (classic carp net-scale margin), dark bronze-umber dorsal top edge, crisp horizontal row of dark-dotted lateral line tube scales across the middle, and lower ventral edge glowing with a warm subtle sunset orange-vermilion and golden-apricot blush, wet glossy slime coat, flat orthographic lighting.

3. 文件名：`skin_culter_mirror_chrome_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a Lake Taihu predatory topmouth culter (Culter alburnus, skygazer翘嘴鲌), ultra-dense tiny tightly-packed mirror-reflective silver cycloid scales, cool steely slate-cyan and smoky blue-grey narrow dorsal top strip smoothly transitioning into blinding liquid-chrome mirror-silver mid-flanks with dazzling metallic guanine specular sheen and subtle icy pearl iridescence, crisp fine horizontal lateral line running across the flank, grading into pure bright snow-silver ventral scales along the bottom edge, sleek hydrodynamic wet surface, uniform flat lighting.

4. 文件名：`skin_bighead_marble_mottled_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a giant reservoir bighead carp (Hypophthalmichthys nobilis, variegated花鲢/鳙鱼), covered in extremely tiny dense micro-scales forming a smooth satin-metallic dark pewter and tarnished silver-grey base, richly patterned across the upper and mid flanks with organic Chinese ink-wash style irregular charcoal-black and muted smoky antique-gold cloudy marbled blotches and mottled rosettes, dark slate-black dorsal top edge grading down through the marbled mid-flank into a pale silvery-cream mottled belly at the bottom edge, moist glossy mucus sheen, flat full-bleed scan.
```

---

## Pack H：`fida_vol8_skins_freshwater_b_4.zip`（溪流婚姻色微物与镇潭百斤巨物 3D 鱼皮 · 4 张）

### 3D 模型贴合说明
- **视觉张力极值包**：既有山溪清水中犹如宝石般绚烂的婚姻色马口/溪石斑与电光银白条，也有深潭底部鳞如玄铁重甲的百斤古鱼 Boss，以及海钓夜光拟乌贼半透明动态色素细胞外套膜。
- **挂载网格**：`#05 ~ #07` 直接挂载对应淡水微物与巨物 Boss 鱼身；`#08` 包覆 `squid` 3D 锥形外套膜与菱形肉鳍网格。

### 一键复制丢给 GPT 指令块（Pack H）

```text
请帮我连续生成以下 4 张「溪流婚姻色微物、百斤镇潭巨物与鱿鱼外套膜 3D 模型专属表皮贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素，按精确文件名保存为 PNG，并打包成一个压缩包 `fida_vol8_skins_freshwater_b_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 第 5~7 张严格遵守：100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024.
- 第 8 张鱿鱼外套膜同样为 100% flat orthographic cephalopod mantle skin unwrap, edge-to-edge full bleed 1024x1024, NO tentacles, NO eyes, NO isolated squid cutout, zero text/watermark.

5. 文件名：`skin_topmouth_nuptial_rainbow_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a breeding-season male Chinese hooksnout carp / pale chub stream minnow (Opsariichthys bidens / Zacco platypus, 婚姻色马口鱼/溪石斑) in peak nuptial coloration, rich mossy olive-green and bronze dorsal top edge, mid-flank adorned with 10 vivid vertical iridescent peacock-turquoise and cobalt-emerald bars alternating with glowing coral-pink, fiery salmon-orange, and rose-gold nuptial flush across glistening medium cycloid scales, grading smoothly at the bottom edge into a warm blush-ivory and pearlescent silver belly, wet crystal stream sheen, flat orthographic scan.

6. 文件名：`skin_sharpbelly_silver_flash_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a wild freshwater sharpbelly / whitefin culter minnow (Hemiculter leucisculus, 银白餐条/白条), delicate semi-translucent bright silver-white deciduous fine scales with high guanine flash, pale misty greenish-ash dorsal top edge, a luminous subtle emerald-cyan and ice-blue iridescent lateral shimmer band running horizontally along the mid-flank above a gently downward-curving thin lateral line of tiny pores, transitioning into dazzling pure snow-pearl white belly skin at the bottom edge, clean uniform lighting.

7. 文件名：`skin_giant_ancient_obsidian_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of an ancient 100-pound abyssal river-pool guardian monster fish Boss (giant ancient black carp / mythical river leviathan), massive thick weathered obsidian-black and deep dark greenish-bronze armor-plate scales, weathered scale rims gleaming with subtle tarnished antique-gold patina and ancient metallic bronze mineral sheen, authentic faint pale battle scars and underwater rock-scrape marks across aged scale plates, pitch-obsidian dorsal top edge grading down to smoky dark gunmetal-pewter ventral plates at the bottom edge, heavy wet primeval mucus coat, flat full-frame unwrap.

8. 文件名：`skin_squid_chromatophore_mantle_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro biological PBR mantle skin texture unwrap of a live bigfin reef squid (Sepioteuthis lessoniana, 莱氏拟乌贼/鱿鱼), smooth scaleless semi-translucent milky opalescent pearl-jelly epidermis with subtle cyan-violet iridophore sheen, densely speckled with thousands of organic expanded and contracted oval chromatophore pigment spots in deep wine-crimson, purplish-maroon, warm amber-brown, and golden-ochre, denser ruby-brown chromatophore concentration along the top dorsal mantle edge smoothly thinning out into glowing translucent pearlescent opal-white skin along the bottom ventral edge, slick wet seawater gloss, NO tentacles, flat full-bleed scan.
```

---

## Pack I：`fida_vol8_skins_ocean_4.zip`（四大远海/近海传奇路亚鱼王专属 3D 鱼皮 · 4 张）

### 3D 模型贴合说明
- **海钓终极颜值担当**：礁石海岸与远海船钓最具辨识度的四大海水目标鱼——太平洋蓝鳍金枪鱼的深海群青金属流线纹、七星海鲈的背部黑星斑、青花鱼的电光翡翠虫纹虎斑，以及竹荚鱼/沙丁鱼侧线立体锋利的骨质棱鳞（Scutes）。

### 一键复制丢给 GPT 指令块（Pack I）

```text
请帮我连续生成以下 4 张「远海与近海传奇海钓路亚鱼王 3D 模型表面专属展开鱼皮贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素，按精确文件名保存为 PNG，并打包成一个压缩包 `fida_vol8_skins_ocean_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero perspective camera angle, zero ocean background, zero text/watermark.
- 严禁出现鱼头、鱼眼、鱼鳍或整条金枪鱼/海鲈轮廓！整张图必须是 100% 铺满画布的平直海水鱼皮微距展开图！

9. 文件名：`skin_bluefin_pelagic_indigo_slimshi.png`
   精确输出尺寸：`1024x1024` (1:1)
   生图 Prompt：
   100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a giant Pacific bluefin tuna (Thunnus orientalis), sleek ultra-smooth metallic skin with microscopic embedded scales, top dorsal zone in deep midnight pelagic indigo, abyssal cobalt-blue, and dark gunmetal-navy metallic sheen, flashing a vibrant electric royal-blue and violet-rose iridescent transition band along the lateral line, grading into mirror-like opalescent silver-pink and mother-of-pearl lower flanks marked with characteristic faint vertical-oblique pale silvery-white chevron bars and oval spots toward the luminous silver-white bottom belly edge, wet pelagic gloss, flat orthographic unwrap.

10. 文件名：`skin_seabass_sevenstar_spotted_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of an East Asian spotted sea bass / Japanese Suzuki (Lateolabrax maculatus, 七星海鲈/花鲈), crisp finely-toothed ctenoid silver scales, upper dorsal third in cool metallic greenish-slate and steel silver-grey clearly scattered with distinct crisp round jet-black "seven-star" spots above and along a clean dark-etched horizontal lateral line, smoothly grading below the lateral line into spotless brilliant snow-white and bright platinum-silver scales at the bottom ventral edge, wet coastal saltwater sheen, uniform flat lighting.

11. 文件名：`skin_mackerel_emerald_tiger_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a Pacific chub mackerel (Scomber japonicus, 太平洋青花鱼/鲐鱼), upper half dazzling in electric emerald-turquoise, viridian-teal, and sapphire-cyan metallic sheen boldly patterned with intricate wavy dark-navy vermiculated worm-track tiger stripes and zigzag ripples, transitioning across a faint golden-champagne iridescent lateral sheen into a luminous pearlescent silver-white belly lightly peppered with faint dusky-grey speckles near the mid-lower flank and pure mother-of-pearl white at the bottom edge, slick wet skin, flat orthographic scan.

12. 文件名：`skin_horsemackerel_scute_lateral_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic fish flank skin texture unwrap, horizontal head-to-tail seamless flow, natural biological countershading (darker dorsal top edge smoothly grading into lateral line and pearlescent belly at bottom edge), NO fins, NO eyes, NO fish silhouette cutout, edge-to-edge full bleed 1024x1024, zero text/watermark, photorealistic macro PBR skin texture of a Japanese jack mackerel / horse mackerel (Trachurus japonicus, 竹荚鱼近海棱鳞皮), upper dorsal band in warm champagne-olive gold and bronze-cyan metallic sheen, featuring a prominent continuous horizontal row of raised sharp armor-like bony keel-scales (scutes) curving gently across the mid-lateral line catching crisp silver-gold highlights, flanked below by smooth gleaming bright coastal chrome-silver and rainbow-opalescent guanine skin fading into pure pearlescent white at the bottom belly edge, wet seawater sheen, flat full-bleed unwrap.
```

---

## Pack J：`fida_vol8_kitchen_3d_food_4.zip`（3D 厨房案板生鲜食材与酥脆熟食模型表面 · 4 张）

### 3D 模型贴合说明
- **让渔获料理环节食欲拉满**：在厨房操作台将亲手钓获的鲜鱼片成晶莹生鱼柳、炸成金黄酥脆糖醋鱼块、蒸出葱油鲜香成菜，以及处理深绯红斑纹大龙虾时，直接赋予 3D 食材网格米其林级微距质感。
- **挂载网格**：
  13. `food_fish_fillet_translucent_myomere_slimshi.png`（`1024×1024`）→ 包覆 3D 厨房案板去皮生鱼柳、生鱼片切块（`sashimi` / `fillet`）三维肉块表面。
  14. `food_crispy_fried_golden_crust_slimshi.png`（`1024×1024`）→ 包覆松鼠桂鱼花刀炸鱼体、香煎/酥炸鱼排 3D 熟食网格。
  15. `food_steamed_fish_scallion_ginger_slimshi.png`（`1024×1024`）→ 包覆清蒸整鱼/鱼段出锅热油浇淋后的 3D 成菜表皮网格。
  16. `skin_lobster_crimson_mottled_shell_slimshi.png`（`1024×1024`）→ 包覆海钓/海鲜池 3D 大龙虾（`lobster`）头胸甲、腹甲节片与粗壮触角基柄表面。

### 一键复制丢给 GPT 指令块（Pack J）

```text
请帮我连续生成以下 4 张「3D 厨房生鲜鱼肉、酥炸/清蒸料理表面与 3D 龙虾甲壳无缝 PBR 贴图」，全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素，按精确文件名保存为 PNG，并打包成一个压缩包 `fida_vol8_kitchen_3d_food_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- 100% flat orthographic macro texture scan, edge-to-edge full bleed filling 100% of the 1024x1024 square canvas, seamless tileable on edges, zero perspective camera angle, zero plates/bowls/chopsticks/cutting-board borders, zero isolated food silhouette, zero vignette, zero text/watermark.
- 绝对不要画盘子边缘、砧板木框或整只龙虾外形！整张画布 100% 面积必须全是展平铺满的食材肉质、酥皮或甲壳微距表面本身！

13. 文件名：`food_fish_fillet_translucent_myomere_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro texture scan, edge-to-edge full bleed 1024x1024, 4-way seamless tileable, zero perspective camera angle, zero text/watermark, photorealistic culinary PBR surface texture of freshly sliced skinless raw sashimi-grade white-fish fillet flesh, glistening crystal-translucent jade-white and pearlescent ivory raw fish meat with subsurface scattering, clearly displaying rhythmic parallel chevron-shaped white connective-tissue myomere muscle segments (snowy collagen striations) and a delicate blush band of soft sakura-pink and rose-ruby lateral bloodline muscle (chiai), moist fresh knife-cut gloss, no plate, no skin scales, uniform flat studio softbox lighting.

14. 文件名：`food_crispy_fried_golden_crust_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro texture scan, edge-to-edge full bleed 1024x1024, 4-way seamless tileable, zero perspective camera angle, zero text/watermark, photorealistic culinary PBR surface texture of freshly wok-fried Mandarin squirrel-fish (Songshu Guiyu) and crispy golden battered fish fillet crust, ultra-crispy blistered golden-amber tempura-starch craggy crust with airy micro-bubbles and toasted honey-brown crisp ridges, glazed in a glossy translucent sweet-and-sour amber-tangerine reduction sauce catching warm appetizing specular highlights and a few tiny toasted white sesame specks, no plate edges, flat overhead food material scan.

15. 文件名：`food_steamed_fish_scallion_ginger_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro texture scan, edge-to-edge full bleed 1024x1024, 4-way seamless tileable, zero perspective camera angle, zero text/watermark, photorealistic culinary PBR surface texture of Cantonese style freshly steamed whole fish skin hot from the steamer, tender moist silvery-slate cooked gelatinous fish skin with delicate heat-split crevices revealing snowy tender white fish meat underneath, artfully topped across the surface with curled julienned emerald-green spring-onion scallion threads, fine pale-gold ginger needles, vibrant crimson chili threads, and glistening droplets of savory amber steamed-fish soy sauce and sizzling aromatic oil sheen, flat top-down full-bleed surface scan.

16. 文件名：`skin_lobster_crimson_mottled_shell_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro texture scan, edge-to-edge full bleed 1024x1024, 4-way seamless tileable, zero perspective camera angle, zero text/watermark, photorealistic biological PBR crustacean carapace surface texture of a live spiny rock lobster shell, hard polished calcified chitinous exoskeleton richly marbled in deep lacquer-crimson, burnt vermilion-red, fiery tangerine-gold, and dark mahogany-burgundy organic mottling, dotted with tiny smooth ivory-tipped calcified shell nodules and microscopic sensory pits, wet glossy seawater specular finish, NO lobster legs, NO antennae, NO eyes, full-frame flat shell surface only.
```

---

## Pack K：`fida_vol8_vfx_critter_3d_4.zip`（3D 流体切水白沫丝带与庭院萌宠羽毛皮毛贴图 · 4 张）

### 3D 模型贴合说明
- **动态水花灵魂 + 庭院生机点睛**：
  17. `vfx_wake_seafoam_lace_cutout_slimshi.png`（`1024×1024`）→ **纯黑底 `#000000` 水平无缝丝带贴图**：专供船尾/泳鱼开尔文 V 字尾迹浪、拟饵水面拖行波爬水花与主线大力抽竿高速切水刀痕的 3D 条带网格（`Ribbon Mesh`），左右 `U` 方向完美无缝滚动，上下 `V` 边缘渐隐入纯黑背景，经加色混合或 `customCutoutAlphaTex()` 抠图后毫无生硬方框边！
  18. `vfx_caustics_chromatic_shimmer_slimshi.png`（`1024×1024`）→ **纯黑底 `#000000` 四方无缝光学焦散网**：用于室内巨型水族缸底砂、水草叶面与清澈山溪浅滩河床的双层错位滚动焦散投影，带极细微棱镜红青蓝七彩色散边。
  19. `critter_shiba_sesame_red_fur_slimshi.png`（`1024×1024`）→ 包覆私家山庄与邻家院落 3D 赤柴犬身体躯干与颈背网格，呈现温暖蓬松的双层短绒毛流与奶油白（Urajiro）下腹自然过渡。
  20. `critter_heron_slate_feather_vane_slimshi.png`（`1024×1024`）→ 包覆水边静立守鱼的 3D 苍鹭（及海港滑翔海鸥）覆羽与飞羽网格，展现清晰叠瓦状正羽羽轴与丝绒羽枝。

### 一键复制丢给 GPT 指令块（Pack K）

```text
请帮我连续生成以下 4 张「3D 流体切水蕾丝白沫丝带、水下七彩焦散光网与 3D 庭院柴犬绒毛/苍鹭正羽贴图」（第 17、18 张为纯黑底 `#000000` 特效贴图，第 19、20 张为满幅无缝生物毛羽 PBR 贴图），全部完成后使用 Python (Pillow) 严格校验并缩放到 `1024x1024` 像素（并确保第 17 张上下外边缘严格收敛为纯黑 `RGB(0,0,0)` 且左右边缘像素无缝衔接），按精确文件名保存为 PNG，打包成 `fida_vol8_vfx_critter_3d_4.zip` 提供下载链接。不要中途询问确认，一次全部跑完！

【全局硬性铁律（每张必须严格遵守）】
- zero perspective camera angle, zero 3D animal silhouette, zero sky/water horizon, zero text/watermark.
- 第 17 张必须是纯黑底 `RGB(0,0,0)` 上水平横贯的「网状蕾丝白沫气泡带」（左右无缝循环，上下自然羽化进纯黑底，严禁触碰上下画框边缘！）；第 18 张为纯黑底 `RGB(0,0,0)` 四方无缝焦散光网；第 19、20 张严禁画出狗头、狗耳朵、鸟头或整只翅膀轮廓，必须是 100% edge-to-edge full bleed 的皮毛/羽毛表皮贴图！

17. 文件名：`vfx_wake_seafoam_lace_cutout_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic top-down game VFX ribbon cutout texture isolated on a 100% solid pure black (#000000, RGB 0,0,0) background, zero perspective camera angle, zero text/watermark, a horizontally seamless looping "Seamless Lace Seafoam Ribbon" designed for 3D Kelvin boat wake and high-speed fishing line slicing water trails, spanning continuously from the exact left edge to the exact right edge across the middle 55% of the canvas, intricate cellular lacy white water-foam webbing, stretched hydrodynamic micro-bubble filaments, and frothy aerated pearl-white splash tendrils, softly and organically feathering/dissolving into fine dispersing micro-bubbles and 100% solid pure black (#000000) across the top 22% and bottom 22% margins (strict zero hard cutoff at top and bottom edges, zero blue or grey water tint in the black background).

18. 文件名：`vfx_caustics_chromatic_shimmer_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic game VFX additive light-map texture on a 100% solid pure black (#000000, RGB 0,0,0) background, edge-to-edge 4-way seamless tileable 1024x1024, zero perspective camera angle, zero text/watermark, natural underwater sunlit water-surface refraction caustics network for crystal-clear stream beds and giant glass aquariums, interconnected voronoi-like dancing bright white-gold light filaments and sharp cusp focal nodes delicately rimmed with subtle physically-accurate prismatic chromatic dispersion (faint spectral cyan-blue on inner edges and warm amber-violet micro-fringes on outer cusps), pure jet-black (#000000) cells between light webs for clean additive blending, no sandy floor texture baked in.

19. 文件名：`critter_shiba_sesame_red_fur_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro biological PBR fur texture unwrap, horizontal seamless flow, edge-to-edge full bleed 1024x1024, zero perspective camera angle, zero dog face/eyes/ears/legs, zero silhouette cutout, zero text/watermark, photorealistic plush double-coat fur surface of a courtyard red Shiba Inu dog body, dense fluffy short guard hairs layered over soft dense cream undercoat flowing neatly horizontally from left to right, rich warm toasted-sesame ginger, golden-cinnamon, and foxy red-orange coat across the upper and middle zones smoothly and softly grading downward in the bottom 25% into fluffy warm creamy ivory-white ventral fur (authentic Shiba Urajiro countershading), crisp individual hair strand clumping and soft sunlit plush velvet sheen, uniform flat studio lighting.

20. 文件名：`critter_heron_slate_feather_vane_slimshi.png`
    精确输出尺寸：`1024x1024` (1:1)
    生图 Prompt：
    100% flat orthographic macro biological PBR plumage texture scan, 4-way seamless tileable, edge-to-edge full bleed 1024x1024, zero perspective camera angle, zero bird head/beak/wingtip cutout, zero text/watermark, photorealistic overlapping imbricated contour and covert wing feathers of a waterside grey heron (Ardea cinerea) and coastal gull, neat shingle-like rows of sleek water-repellent feathers in refined misty slate-blue, cool ash-grey, and silvery pearl-grey with crisp slender dark-charcoal central feather shafts (rachis) and pale frosted-ivory feather margins, ultra-fine parallel microscopic feather barbules catching a soft silky sheen, uniform flat overcast daylight.
```

---

## 入库前 Pillow 自动质检与引擎热挂载流水线

当 **Pack G ~ Pack K** 共 5 个 `.zip`（20 张 `*_slimshi.png`）生成下载后，可直接按统一规范入库，与前序资产共同组成 **277 张定制贴图库**：

1. **鱼皮展开与满幅 PBR 防翻车校验（`#01 ~ #16`、`#19 ~ #20` 共 18 张）**：
   - 校验分辨率严格为 `1024×1024`，四角 `32×32` 像素无纯黑/纯白留白框，确保 100% 满幅展开（Full Bleed）；
   - 校验 `#01 ~ #12` 鱼皮及 `#19` 柴犬毛皮满足自然背腹明暗过渡（顶部 `V` 均值色温/明度深于底部珍珠腹白/奶油腹毛区），左右边缘水平接缝平滑连续。
2. **纯黑底流体/光学特效校验（`#17` 蕾丝白沫带、`#18` 七彩焦散网）**：
   - `#17 vfx_wake_seafoam_lace_cutout_slimshi`：校验上下边缘 `16px` 区域 `99%+` 像素满足 `max(R,G,B) <= 6`（严格羽化归零不切边），同时左右 `x=0` 与 `x=1023` 像素列无缝循环（`wrapS = RepeatWrapping, wrapT = ClampToEdgeWrapping`）；
   - `#18 vfx_caustics_chromatic_shimmer_slimshi`：校验暗部底色纯净收敛至 `#000000`，支持四方无缝 `RepeatWrapping` 与 `AdditiveBlending` 叠加。
3. **一键转码与零 404 注册**：
   - 统一转存高质量 `.jpg`（`quality=92, subsampling=0`）至 `/Users/slimshi/VSCode/Tencent/fishing-game/fida/assets_slimshi/custom_slimshi/*_slimshi.jpg`，并将全部 20 个词干登记进 `js_slimshi/customtex_slimshi.js` 的 `OPTIONAL_CUSTOM_STEMS` 集合，即刻实现 **全游戏 41/41 物种 100% 独立定制 3D 鱼皮** 与厨房/特效/萌宠全链路高清覆盖！
