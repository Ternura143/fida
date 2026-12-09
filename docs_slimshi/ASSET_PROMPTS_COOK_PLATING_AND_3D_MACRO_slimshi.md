# Cook Plating & 3D Macro Prompt Packs

Copy one pack at a time into a fresh ChatGPT image-generation chat. Each pack asks for `4` images bundled into a single zip so the owner can regenerate bespoke culinary or tackle textures on demand.

## Pack C1 · 3D Gourmet Garnish Cutouts

Use this when you want fine garnish silhouettes for plated fish: scallion curls, ginger threads, chili rings, and cilantro leaves on pure `#000000` for clean cutout extraction.

```text
Please generate 4 pure 3D garnish cutout images and package them into a single zip named `fida_packC1_gourmet_garnish_cutouts_4_slimshi.zip`.

GLOBAL RULES:
- Every image must be a strict flat orthographic top-down 3D cutout sheet on a 100% pure solid #000000 background.
- Render only the garnish pieces themselves, edge-to-edge, with zero bowl, zero plate, zero chopsticks, zero shadow on the black background, zero text, zero watermark, zero perspective tilt.
- Lighting must be soft, even, appetizing macro studio light with clean anti-aliased edges.
- Use Python PIL verification to guarantee exact dimensions and filenames before zipping.
- Save all 4 files as PNG with transparent-ready clean edges against pure black.

1. `cook_garnish_scallion_curls_cutout_slimshi.png` (1024x1024)
Dense Michelin-style curled emerald scallion ribbons, long thin translucent green-white loops and arcs, lightly oiled, fine knife-cut, elegant variation in curl diameter, zero tangled mush, zero broken blunt ends.

2. `cook_garnish_ginger_threads_cutout_slimshi.png` (1024x1024)
Fine pale-gold translucent ginger threads, hair-thin julienne, softly curled, dry-clean knife edges, slight natural variation in length, zero chunky strips, zero muddy beige clumps.

3. `cook_garnish_chili_rings_cutout_slimshi.png` (1024x1024)
Ruby red and vermilion fresh chili rings, crisp wet cut faces with visible seeds and thin membranes, mixed ring diameters, glossy but not plastic, zero whole chilies, zero perspective overlap stacks.

4. `cook_garnish_cilantro_leaves_cutout_slimshi.png` (1024x1024)
Fresh cilantro leaves with thin stems, delicate serrated leaf lobes, vivid herbal green with subtle yellow-green highlights, clean separated silhouettes, zero bouquet bunches, zero wilt.
```

## Pack C2 · 3D Crispy Fin & Caramelized Sauce Glaze PBR UV Maps

Use this when you want prettier cooked-fish fin membranes and more luxurious glaze/oil surfaces for whole-fish hero shots.

```text
Please generate 4 pure 3D PBR texture maps and package them into a single zip named `fida_packC2_crispy_fin_and_glaze_uv_4_slimshi.zip`.

GLOBAL RULES:
- These are flat orthographic 3D texture maps only, filling the entire frame edge-to-edge.
- Zero whole-fish silhouette, zero plate, zero bowl, zero garnish sitting on top, zero utensils, zero background border, zero perspective tilt, zero text, zero watermark.
- Appetizing Michelin culinary color only: warm honey-gold, amber, chestnut caramel, pearly ivory, clear hot-oil highlights.
- Use Python PIL verification to guarantee exact dimensions and filenames before zipping.
- Save BaseColor maps as JPG and normal maps as JPG on a neutral #8080FF tangent-space base.

1. `cook_fin_caudal_crispy_amber_uv_slimshi.jpg` (1024x1024)
Flat seamless PBR BaseColor map of a delicate cooked teleost tail-fin membrane: translucent honey-amber collagen web, pale toasted chestnut trailing tips, visible fine ray structure, slightly darker caramelized edge accents, never burnt black, never muddy grey.

2. `cook_fin_caudal_crispy_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space normal map for a fish caudal fin: fine bifurcating rays, subtle membrane pleats, gently scalloped trailing edge, zero baked lighting, neutral #8080FF base.

3. `cook_glaze_braised_caramelized_uv_slimshi.jpg` (1024x1024)
Flat seamless PBR BaseColor map of a rich Chinese caramelized soy glaze: ruby-amber to mahogany reduction, clear hot-oil gloss, subtle meniscus pooling, warm sugar lacquer depth, zero black scorch, zero opaque inkiness.

4. `cook_glaze_hot_oil_meniscus_normal_map_slimshi.jpg` (1024x1024)
Strict tangent-space normal map for glossy plated glaze and hot-oil surface: fine ripples, slight pooled edge meniscus, tiny oil-bead domes, smooth viscous lacquer flow, neutral #8080FF base, zero baked shadows.
```

## Pack C3 · 3D Lure Holographic Foil & Braided Spool Micro-UVs

Use this when you want extra-premium lure foil shimmer and finer braided-line spool detail for close-up fishing gear renders.

```text
Please generate 4 pure 3D UV texture maps and package them into a single zip named `fida_packC3_lure_holofoil_and_braided_spool_4_slimshi.zip`.

GLOBAL RULES:
- All images must be flat orthographic UV maps only, filling the entire frame edge-to-edge.
- Zero full lure product photo, zero spool silhouette, zero background props, zero perspective tilt, zero text, zero watermark.
- Metallic and polymer optics should feel premium, realistic, and micro-detailed, not fantasy neon.
- Use Python PIL verification to guarantee exact dimensions and filenames before zipping.
- Save BaseColor maps as JPG and normal maps as JPG on a neutral #8080FF tangent-space base.

1. `lure_holofoil_scale_flash_uv_slimshi.jpg` (1024x512)
Horizontal cylindrical UV map for lure foil: ultra-fine holographic baitfish foil, silver-champagne base, subtle cyan-magenta-gold angle-shift flashes, tiny compressed fish-scale facets, premium saltwater hardbait finish, no giant rainbow bands.

2. `lure_holofoil_microfacet_normal_map_slimshi.jpg` (1024x512)
Strict tangent-space normal map for lure foil: stamped micro-scale facets, shallow foil embossing, fine longitudinal baitfish flank structure, neutral #8080FF base, zero baked highlights.

3. `line_braided_spool_micro_weave_uv_slimshi.jpg` (1024x512)
4-way seamless braided spool surface map: densely packed premium PE braid wraps, fine over-under helical carriers, pearl-silver neutral line color for tinting, crisp crossover valleys, soft silicone-coated thread sheen.

4. `line_braided_spool_micro_normal_map_slimshi.jpg` (1024x512)
Strict tangent-space normal map for braided fishing line wraps: precise helical braid crown relief, crossover saddles, micro-filament twist texture, neutral #8080FF base, zero baked shadows.
```

## Notes

- `Pack C1` is best for `alphaMap` / cutout workflows.
- `Pack C2` is best for plated fish finish upgrades, crispy tail fins, and hero glaze passes.
- `Pack C3` is best for lure, spool, and close-up tackle presentation shots.
