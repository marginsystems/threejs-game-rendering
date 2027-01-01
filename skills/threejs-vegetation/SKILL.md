---
name: threejs-vegetation
description: Add realistic trees, bushes, ferns, flowers and grass to a Three.js browser game. Use when a scene needs greenery, a forest, a meadow or roadside plants, or when existing plants look low poly, blobby, evenly scattered, pasted onto the ground, neon green, black underneath or flickery in the distance. Covers choosing assets, ecological placement, foliage shading, grounding, wind and LOD, with tested TypeScript helpers for scattering and leaf shading.
---

# Realistic vegetation for Three.js

Plants look wrong for a handful of repeatable reasons: shapes built from code instead of photographs, leaves at the wrong size, one random draw per plant, and nothing shared between plant and ground. Work through the steps in order. Each one is cheaper than redoing the one before it.

Start by naming the place: a real region, a season and the camera height. Pick five to ten named species that grow there together. Fix three camera poses (open ground, the edge of a wood, under the canopy) and compare every change at those poses.

The numbers below come from a temperate woodland built for Three.js r180. Treat them as starting points and tune them against your own scene.

## 1. Get real plant assets

Never model crowns from spheres, cones or untextured strips, and never draw leaves with canvas strokes next to photographic ground.

| Need | Use |
| --- | --- |
| A few small plants up close | Poly Haven `fern_02`, `grass_medium_01`, `grass_medium_02`, `celandine_01`, `periwinkle_plant`, `shrub_02`, `shrub_03`, `weed_plant_02`, `nettle_plant` |
| Trees or bushes you must build | Branch clusters baked from CC0 leaf photos (ambientCG `LeafSet*`, `Foliage*`) on a grown skeleton. See [assets](references/assets.md) |
| A ready temperate biome, if the user wants one | The optional Greenery kit, with a free sampler. See [kit](references/kit.md) |
| Rocks, logs, stumps | Poly Haven `rock_moss_set_01`, `rock_moss_set_02`, `dead_tree_trunk`, `dead_tree_trunk_02`, `tree_stump_01`, `tree_stump_02`, `dry_branches_medium_01` |
| Bark and forest floor | Poly Haven `bark_willow_02`, `pine_bark`, `bark_brown_02`, `forrest_ground_01`, `forest_leaves_04`, `leafy_grass` |

- Poly Haven's full trees have 0.5 to 7 million triangles. Use them as a source for baking. A generic decimator destroys leaf cards.
- Poly Haven glTF exports drop alpha. Download the separate `Alpha` or opacity map and pack it into base color. $threejs-photogrammetry covers fetching and checking scans.
- Keep two or three variants per species. Scale within 0.7 to 1.3. For a bigger plant, add branches or pick a bigger variant.
- Check the license before shipping. Megascans, SpeedTree and most store packs forbid redistribution. See [sources](references/assets.md#sources-and-licenses).

## 2. Calibrate color and light first

Test one tree and a 20 m patch of grass under the game's real sky and sun before planting a world.

- Mean leaf albedo is 0.06 to 0.12 linear luminance, grass 0.08 to 0.13. A typical leaf is about (0.06, 0.10, 0.03). Raw leaf photos are often three times too bright.
- Roughness 0.6 to 0.9, metalness 0, specular cut to 10 to 30 percent. Full specular on cards flashes white against the sun.
- Bend leaf normals outward (70 to 90 percent), about half toward the crown and half toward the local clump, and do not flip them on back faces. One normal field for the whole crown makes it look like a painted ball. Grass uses mostly the ground normal.
- Add light passing through leaves, using a shadow lookup taken deeper toward the sun than the one for direct light. Without it backlit plants are black cutouts.
- Darken with baked vertex occlusion, about 0.4 inside the crown to 1.0 outside. Apply it fully to sky light and at half strength to sunlight. Count each darkening once.

[foliage.ts](assets/foliage.ts) does most of this for any `Mesh` or `InstancedMesh`. Copy it with its license into the game. The shader code and its use are in [shading](references/shading.md).

## 3. Place plants by ecology

Plant the largest things first and let each layer read what the one before it left. [scatter.ts](assets/scatter.ts) implements this without dependencies. Details and numbers are in [placement](references/placement.md).

1. Derive fields from the terrain: slope, moisture, a forest mask, signed distance to the forest edge, distance to paths and water.
2. Trees about 6 to 8 m apart, none above 35 to 40 degrees of slope. Stamp each crown into a canopy map.
3. Rocks, fallen logs and stumps go in right after the trees, in loose groups, and keep later plants out of their footprint.
4. Bushes gather in a belt from about 8 m outside the forest edge to 12 m inside. Tall herbs and flowers sit just outside that. Ferns and low cover take the shade. Grass fills open ground and thins under canopy.
5. Choose species per patch of 10 to 40 m so the same kind grows together. Leave 20 to 40 percent of the ground quieter.
6. Read the same material masks the ground shader uses. No grass on rock, sand or paving.
7. Keep paths and play space clear, and shorten grass over the last metre before a path.

## 4. Join every plant to the ground

This step removes the pasted-on look.

- Paint one top-down cover map from the planting: litter under crowns, darker soil and contact shade at trunks, worn earth on paths. The ground shader and the plants both read it.
- Blend the lowest third of grass and small plants toward the ground color, and blend more with distance.
- Drive one broad tint (20 to 100 m) from moisture and noise and apply it to ground and plants alike.
- Extend trunks 0.4 m or more below the origin, add a root flare, and fit the base to the slope. Tilt small plants with the slope and keep trees upright.
- Put something at the foot of large plants: litter, a fern, a sapling, stones.
- Bury rocks and logs by a tenth to a fifth of their height, keep grass out of their footprint and blend their base into the ground color.
- Beyond the grass radius, tint the ground to the average grass color and add clump-scale variation so no ring shows. Measure both sides of the handoff in one screenshot and match brightness and contrast.

## 5. Keep it affordable and stable

Triangle budgets per level of detail:

| Asset | Near | Middle | Far | Then |
| --- | --- | --- | --- | --- |
| Tree | 10 to 20k | 3 to 6k | 1 to 1.8k | impostor from about 120 m |
| Bush | 3 to 6k | 1 to 1.5k | 150 to 400 | impostor from about 70 m |
| Fern | 300 to 600 | 100 | 40 | gone by 60 m |
| Grass patch, 1 m | 100 to 150 | 50 | 16 | gone by 60 to 80 m |
| Rock or log | 2 to 5k | 0.6 to 1.2k | 150 to 300 | gone by 60 to 120 m |

- Instance per variant and level. Build lower levels by dropping whole cards and enlarging the rest from the same skeleton.
- Crossfade levels over a short band with overlapping dithering, so neither level leaves holes. Thin grass gradually, widen what remains and sink it into the ground over the last 40 percent of its range.
- Ship KTX2 textures and meshopt geometry. One biome of 81 models needed about 1.2 GB of graphics memory uncompressed and 360 MB compressed.
- Use alpha test 0.5 with alpha to coverage on a 4x MSAA target, dilated color under transparent texels, and coverage-preserving mips.
- One wind field for everything: a shared direction and scrolling gusts, anchored at the root. Grass receives shadows and casts none.
- Aim for under about 1.5 million plant triangles and 300 plant draw calls in view on desktop. Measure on a real GPU.

## Common mistakes

- Smooth round crowns, or crowns floating above bare limbs.
- Limbs like straight pipes of even thickness, or limbs that end bluntly in midair.
- Cards whose leaves run into the texture edge and end in a straight line.
- Evenly mixed species, or clumps that are all the same size.
- A separate lighting path for grass that drifts from the ground at dusk.
- Recoloring with strong multipliers. Shift hue gently and keep luminance in range.
- Levels of detail with different brightness, which pop as the camera moves.

For alien or stylized plants, keep these rules for structure, luminance, placement and grounding and change one thing, such as hue or a single exaggerated organ. See [other worlds](references/placement.md#alien-and-stylized-plants).

## Check

Start muted. Capture the fixed poses plus one view into a low sun and one from 100 m or more.

- Leaves read at believable size and 10 to 25 percent of the sky shows through a broadleaf crown.
- Backlit leaves glow and shaded undersides keep detail.
- No floating bases, no hard line where a plant meets soil, no plants on paths or rock.
- At least three height layers are visible in a forest view, with groups and gaps.
- Walk 50 m toward a tree line. No popping, no shimmering edges, no visible ring where grass ends. Record consecutive frames and look for spikes in the difference between them.
- Report species and sources, triangle counts per level, instances, draw calls, texture memory and frame time.
