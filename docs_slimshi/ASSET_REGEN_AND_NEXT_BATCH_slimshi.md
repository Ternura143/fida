# Vol.6 增补材质与微瑕重绘资产（共 35 张）100% 验收与 3D 挂载报告

> **最新验收状态**：**Vol.6 新增 18 张 + Redraw 重绘 17 张（去重 `fida_vol6_tackle_5 (1).zip` 后共 35 张高清资产）已 100% 转码验收并真实挂载入库！**  
> **当前在库总量**：`233` 张 `*_slimshi.jpg`（位于 `/Users/slimshi/VSCode/Tencent/fishing-game/fida/assets_slimshi/custom_slimshi/`，全部采用 `q=89, subsampling=0` 高保真转码，根目录 10 个临时 `.zip` 压缩包已校验清理完毕）。  
> **注册与打包状态**：233 个词干已在 `js_slimshi/customtex_slimshi.js` 的 `OPTIONAL_CUSTOM_STEMS` 中 100% 激活注册（`missing assets: 0, problems: 0`）。

---

## 一、本批 35 张资产转码入库与像素级质检结果

### 1.1 Redraw 重绘替换资产（共 17 张 —— 100% 修复前序构图/触边/底色微瑕）

| 类别 | 资产文件名（`.jpg`） | 规格 | 像素复测验收结论 | 挂载/生效位置 |
| :--- | :--- | :---: | :--- | :--- |
| **3D 材质重绘 (3)** | `float_peacock_quill_body_slimshi.jpg` | `1024×1024` | 满幅无缝孔雀羽茎纤维（`lum p05=153.3, p95=206.5`），彻底消除黑棚单物体背景 | `tackle_slimshi.js` 台钓枣核浮漂漂身（漫反射合成 + 微凹凸 + 金箍刻度） |
| | `cook_blue_white_floral_border_slimshi.jpg` | `1024×1024` | 正交满幅景德镇青花缠枝莲釉面（`lum p05=80.3, p95=227.2`），消除圆盘透视白角 | `cookset_slimshi.js` 3D 青花大盘、汤碗叠放与红烧鱼深盘碗壁 |
| | `net_rubber_mesh_closeup_slimshi.jpg` | `1024×1024` | 琥珀水硅胶六角粗网筋 + 炭灰网孔（`bg=(36,39,44)`，前景覆盖率 `44.4%`） | `net_slimshi.js` & `tackle_slimshi.js` 抄网网兜柔和透明镂空（禁阴影、禁 `alphaToCoverage`，零摩尔纹） |
| **UI 圆形徽章 (6)** | `ach_champ_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`（原 `9.2%`），纯黑四角干净居中 | `customtex_slimshi.js` → `achBadgeUrl('champ')` |
| | `ach_giant_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`（原 `9.6%`），巨鲤盘绕完整收于青铜外环内 | `customtex_slimshi.js` → `achBadgeUrl('giant')` |
| | `ach_master_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`（原 `6.6%`），白玉金丝双竿金鲤居中 | `customtex_slimshi.js` → `achBadgeUrl('master')` |
| | `ach_ice_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`（原 `5.3%`），冰洞极光红点鲑轮廓清晰 | `customtex_slimshi.js` → `achBadgeUrl('ice')` |
| | `ach_lurker_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`，月光银框与荧光绿夜光漂尾高对比度显著提亮 | `customtex_slimshi.js` → `achBadgeUrl('lurker')` |
| | `buff_emblem_power_pump_slimshi.jpg` | `512×512` | 外框触边率 `0.00%`（原 `3.1%`），满弓金焰纹章醒目易读 | `customtex_slimshi.js` → `buffEmblemUrl('power_pump')` |
| **物种图鉴卡 (6)** | `dex_giant_slimshi.jpg` | `960×540` | 金色水下丁达尔光束+银色轮廓光，巨青剪影与碧青深水背景分离度极佳 | `customtex_slimshi.js` → `dexCardUrl('giant')` |
| | `dex_blackcarp_slimshi.jpg` | `960×540` | 乌金青鱼侧视全貌居中，首尾留白充足，浅绿卵石河床衬托清晰 | `customtex_slimshi.js` → `dexCardUrl('blackcarp')` |
| | `dex_crab_slimshi.jpg` | `960×540` | 双侧钴蓝蟹螯与泳足 100% 完整入画，四周留白舒展 | `customtex_slimshi.js` → `dexCardUrl('crab')` |
| | `dex_burbot_slimshi.jpg` | `960×540` | 江鳕下颌须与圆尾鳍完整居中，冰下豹纹琥珀斑纹锐利 | `customtex_slimshi.js` → `dexCardUrl('burbot')` |
| | `dex_mandarin_slimshi.jpg` | `960×540` | 翘嘴鳜背棘高耸、吻端与圆尾留白充足，江南暗礁景深自然 | `customtex_slimshi.js` → `dexCardUrl('mandarin')` |
| | `dex_grouper_slimshi.jpg` | `960×540` | 褐斑石斑鱼全鱼完整居中，珊瑚礁焦散明快 | `customtex_slimshi.js` → `dexCardUrl('grouper')` |
| **远景天幕 (2)** | `sky_stream_morning_mist_slimshi.jpg` | `1600×900` | 左右地平线松林雾带平滑衔接，晨曦暖粉层次通透 | `customtex_slimshi.js` → `backdropFileFor('stream', ...)` |
| | `sky_surge_foggy_dawn_slimshi.jpg` | `1600×900` | 晨雾丁达尔光束对比度与云海细节显著增强，水平无缝环绕 | `customtex_slimshi.js` → `backdropFileFor('surge', ...)` |

---

### 1.2 黑底抗锯齿 Alpha 提取与去黑边溢色（`customCutoutAlphaTex`）

针对纯黑底/暗孔底生成的 6 张镂空与半透明材质（`foliage_willow_branch_cutout`、`foliage_bamboo_leaves_cutout`、`foliage_reed_plume_cutout`、`foliage_lotus_pad_veined`、`fish_fin_membrane_rays`、`net_rubber_mesh_closeup`），已在 `js_slimshi/customtex_slimshi.js` 中实现并导出 `customCutoutAlphaTex(stem, opts)`：

1. **自适应背景基准检测**：自动采样暗部 5% 分位色值识别纯黑 `(0,0,0)` 或硅胶网孔炭灰底 `(36,39,44)`；
2. **亮度 + 色度联合平滑阈值**：结合 `lumDiff`、`maxDiff` 与叶脉/琥珀胶丝 `chromaDiff` 计算 `smoothstep` 软边缘抗锯齿 Alpha，确保深绿叶脉内部 100% 饱满不漏洞、背景噪点 100% 归零；
3. **边缘去黑溢色（Color Decontamination）+ Mipmap 邻域色彩膨胀**：对半透明边缘反解前景色 `(C - (1 - a) * BG) / max(a, 0.38)`，并对全透明像素填充前景均值及 2 轮四邻域边缘色彩膨胀，彻底杜绝远距离 Mipmap 采样黑边，配合 `DoubleSide` + `alphaTest: 0.32` 呈现干净锐利的 3D 植物剪影。

---

## 二、Vol.6 全部 18 张新 3D 表面贴图挂载清单

### 2.1 第一人称 3D 钓具、轮组与巨物登陆器械（5 张）
1. **`rod_guide_epoxy_silk_wrap_slimshi.jpg`**（`512×512`）
   - **已挂载**：`js_slimshi/rod_slimshi.js` 的 `ROD_MAT.wrap`（全部导环脚清漆环氧绑线套管、前握把止线环、手竿竹节加固箍与竿稍顶环绑线，旋转 90° 使两侧 24K 金丝滚边精准对齐套管首尾）以及 `js_slimshi/seagear_slimshi.js` 管付鹰嘴圆钩朱红绑钩线结。
2. **`rod_fuji_sic_guide_ceramic_slimshi.jpg`**（`512×512`）
   - **已挂载**：`js_slimshi/rod_slimshi.js` 的 `ROD_MAT.insert`（导环及顶环内圈镜面碳化硅 SiC 炫彩陶瓷环 `map` + `bumpMap`）与 `ROD_MAT.frame`（钛合金拉丝导环架）。
3. **`reel_baitcaster_carbon_handle_slimshi.jpg`**（`512×512`）
   - **已挂载**：`js_slimshi/reels_slimshi.js` 的 `M.carbonHandle` 与 `M.carbonDrag`（水滴轮海鸥翼双摇臂、纺车轮 3D 外掠摇臂及碳纤卸力垫片 `map` + `bumpMap`）。
4. **`lure_spinnerbait_hammered_blade_slimshi.jpg`**（`512×512`）
   - **已挂载**：`js_slimshi/tackle_slimshi.js` 复合旋转亮片（`spinner`）锤纹金属叶片与 `js_slimshi/tackle2_slimshi.js` 冰钓锤纹金亮片（`iceJig` spoon）的 `map` + `bumpMap`。
5. **`harpoon_shaft_grip_cord_wrap_slimshi.jpg`**（`512×512`）
   - **已挂载**：`js_slimshi/gaff_slimshi.js` 的 `createHarpoonRig()` 前后两段 3D 防滑沥青麻绳缠绕握把套筒、土耳其绳结箍圈、尾绳扎口箍以及 `createSeaGaff()` 船钩前箍绑绳。

### 2.2 八大钓场 3D 建筑护坡、游艇甲板、木桩与植物镂空（8 张）
6. **`concrete_canal_moss_waterline_slimshi.jpg`**（`1024×1024`）
   - **已挂载**：`js_slimshi/spots_slimshi.js` 的 `buildDitch()`（路边臭水沟两岸 3D 水泥护坡立面及上游涵洞端墙，`v ≈ 0.5` 精确对齐 `y = 0` 水位线，上灰水泥、下湿青苔）。
7. **`pier_pilings_barnacle_timber_slimshi.jpg`**（`1024×1024`）
   - **已挂载**：`spots_slimshi.js`（`harbor` 远海航道三桩系缆木桩簇、`villa` 山庄石桥/水榭木桩、`reservoir` 旧栈桥木桩、`ditch` 挑台木桩）与 `spots4_slimshi.js`（`coast` 礁石海岸潮间带藤壶系船木桩簇）。
8. **`boat_fiberglass_diamond_nonskid_slimshi.jpg`**（`1024×1024`）
   - **已挂载**：`js_slimshi/boat_slimshi.js` 的 `sportBoat()` 远海游艇玻璃钢菱格防滑主甲板与舱盖表面（`map` + `bumpMap`，并移除了 `spots_slimshi.js` 中旧木甲板覆盖逻辑）。
9. **`foliage_lotus_pad_veined_slimshi.jpg`**（`1024×1024`）
   - **已挂载**：`js_slimshi/spots_slimshi.js` 中 `reservoir`、`villa`、`neighbor` 三大钓场的 3D 水面荷叶圆盘（`mountLotusPadCutout`，俯视平面 UV + `DoubleSide` + `alphaTest: 0.32`）。
10. **`foliage_willow_branch_cutout_slimshi.jpg`**（`1024×1024`）
    - **已挂载**：`js_slimshi/spots_slimshi.js` 中 `reservoir`、`villa`、`surge` 岸际 3D 垂柳柔枝叶簇（`DoubleSide` + `alphaTest: 0.32` + 随风垂摆）。
11. **`foliage_bamboo_leaves_cutout_slimshi.jpg`**（`1024×1024`）
    - **已挂载**：`js_slimshi/spots_slimshi.js`（`villa`、`neighbor`）与 `js_slimshi/spots2_slimshi.js`（`stream`）的 3D 江南翠竹林冠层分枝叶簇（`DoubleSide` + `alphaTest: 0.32`）。
12. **`foliage_reed_plume_cutout_slimshi.jpg`**（`1024×1024`）
    - **已挂载**：`js_slimshi/spots_slimshi.js`（`reservoir`、`ditch`、`surge`）与 `js_slimshi/spots2_slimshi.js`（`stream`）的岸际 3D 芦苇秆叶与摇曳芦花穗（`DoubleSide` + `alphaTest: 0.32`）。
13. **`water_normal_micro_wave_slimshi.jpg`**（`1024×1024`）
    - **已注册并预导出**：在 `js_slimshi/customtex_slimshi.js` 中提供 `waterMicroWaveNormalTex({ repeat })`（线性切线空间 `NoColorSpace` + `RepeatWrapping`），供 `water_slimshi.js` 随时直连。

### 2.3 3D 厨房大马士革刀具与红烧浓汤表面（2 张 + 1 张重绘青花）
14. **`blade_damascus_forged_steel_slimshi.jpg`**（`1024×1024`）
    - **已挂载**：`js_slimshi/cookset_slimshi.js` 新增 3D 手工折叠大马士革中式桑刀（`makeCleaverMesh`）与刺身柳刃片鱼刀（`makeYanagibaMesh`），配合高金属度（`metalness: 0.94`）、低粗糙度（`roughness: 0.16`）与各向异性拉丝高光挂载于五大厨房磁吸刀架及刺身料理台。
15. **`broth_braised_amber_gloss_slimshi.jpg`**（`1024×1024`）
    - **已挂载**：`js_slimshi/cookset_slimshi.js` 新增 3D 砂锅/生铁炖锅内的微凸红烧琥珀浓汁液面网格（`rearBraisedPotAndQinghua`，`clearcoat: 1.0, roughness: 0.065`），并与 `cook_blue_white_floral_border_slimshi.jpg` 青花瓷大碗成套陈列。

### 2.4 3D 鱼类解剖器官贴图预导出接口（3 张 —— 待锁释放直连 `fish_slimshi.js`）
16. **`fish_fin_membrane_rays_slimshi.jpg`**（`1024×1024`）→ `fishFinMembraneTex(opts)`（内置黑底去溢色 + 鳍膜骨刺透光梯度 Alpha）；
17. **`fish_operculum_gill_plate_slimshi.jpg`**（`1024×1024`）→ `fishOperculumTex(opts)` / `applyFishOperculumMaterial(mat, opts)`；
18. **`fish_mouth_palate_cartilage_slimshi.jpg`**（`512×512`）→ `fishMouthPalateTex(opts)` / `applyFishMouthPalateMaterial(mat, opts)`。
