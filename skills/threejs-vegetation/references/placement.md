# Placement and composition

The method follows [Horizon Zero Dawn's GPU placement](https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn) and [Far Cry 5's world generation](https://media.gdcvault.com/gdc2018/presentations/ProceduralWorldGeneration.pdf), reduced to what runs on a CPU in a browser.

## Fields

Store each at about 1 m per texel.

| Field | How |
| --- | --- |
| Slope | Angle of the terrain normal |
| Moisture | `0.5 + (blur(height, 14 m) - height) * 0.6`, raised near water, plus slow noise |
| Forest | Painted or from 100 to 150 m noise, times slope and dryness limits |
| Depth | Signed distance in metres to the forest edge, positive inside |
| Verge | Distance to the nearest path or clearing |
| Canopy | Stamped from placed crowns, blurred 6 m |

Offset every threshold by a few metres of noise so no border follows a contour.

## From density to points

Precompute a tileable set of evenly spaced points and order them so each next point is farthest from those already chosen. Give point `i` the threshold `(i + 0.5) / n`. Scale the tile so spacing equals the layer's footprint.

At each point score every species in the layer. The chance that anything grows is `1 - product(1 - score)`. Pick the species in proportion to `score^2`, which keeps groups clean. A filler such as meadow grass takes what is left. Seed jitter, rotation and scale from the tile and point index so chunks can be generated in any order.

## Layers for a temperate wood

| Layer | Footprint | Where |
| --- | --- | --- |
| Canopy trees | 7 m | Inside the forest. Birch and maple near the edge, oak and beech deeper, spruce in its own stands. A rare lone oak in the open |
| Rocks, logs, stumps | 9 m | Loose groups, logs inside the wood, a rare boulder in the open |
| Young trees | 5 m | Scattered inside and along the edge |
| Shrubs | 2.6 m | Depth -9 to +14 m, sparse inside |
| Stones and branches | 5 m | Stones near boulders, branches under canopy |
| Ferns and herbs | 1.2 m | Ferns in moist shade, nettles and bracken at the edge, dock beside paths |
| Flowers | 1.2 m | Tight drifts of one species in the open and along the edge |
| Ground cover | 1.1 m | Ivy and sorrel under trees, litter under crowns |
| Grass | 0.55 m | Everywhere open, shorter by paths, sparse woodland grass in shade |

Generate the small layers in 16 m chunks around the camera.

## Using the helper

Copy [scatter.ts](../assets/scatter.ts) and its license into the game, for example to `src/sim/`. It has no imports and works in metres on a square centered on the origin.

```ts
import { plant, sample } from './scatter.ts'

const wood = plant(
  { size: 200, seed: 7, height: terrainHeight, forest: forestMask, clear: pathMask, bare: rockMask },
  [
    {
      name: 'trees',
      spacing: 7,
      species: [
        { id: 'oak', density: 0.7, depth: [-1, 5, 900, 1000], clump: 0.65, clumpSize: 40, crown: 5, trunk: 0.6 },
        { id: 'birch', density: 0.6, depth: [-4, 1, 15, 30], clump: 0.7, clumpSize: 25, crown: 3, trunk: 0.4 },
      ],
    },
    {
      name: 'shrubs',
      spacing: 2.6,
      clearance: 1.2,
      species: [{ id: 'hazel', density: 0.6, depth: [-9, -3, 5, 14], clump: 0.5, clumpSize: 12, trunk: 0.5 }],
    },
  ],
)

const grass = wood.sow(
  { name: 'grass', spacing: 0.6, clearance: 0, species: [{ id: 'grass', density: 1, canopy: [-1, -0.5, 0.3, 0.8] }] },
  { x0: 0, z0: 0, x1: 16, z1: 16 },
)
const shade = sample(wood.canopy, x, z)
```

- A band is `[from, full, until, gone]`. `depth` and `verge` are in metres, `moisture` and `canopy` run from 0 to 1, `maxSlope` is in degrees.
- `crown` is the radius that shades later layers. `trunk` is the radius that later layers with a `clearance` avoid.
- `fill` lets a species take the space the others leave.
- `sow` grows small plants for one chunk. Chunks join without seams in any order.
- Each plant has position, `scale`, `yaw`, the ground `normal` and a `phase` from 0 to 1 for variation.
- Write `wood.canopy` into a texture to paint litter and shade on the ground.

## Composition

- Few large forms, more medium ones, many small ones. Put small plants around the base of large ones.
- Group one species or one flower color into a mass. Mixed confetti reads as noise.
- Vary the size and spacing of groups.
- Balance dense areas with calm ones. An empty glade gives the eye somewhere to rest.
- Real forest edges step up: herbs for 5 to 10 m, then shrubs, then young trees, then full canopy 15 to 25 m in.
- Break long uniform woods with clearings, a change in height, water or a fallen trunk.
- For a fixed camera, as on a side-on stage, frame with one or two large trunks in the foreground, keep the play area clear and let haze separate the background rows.
- Along a road, keep the first metres low, then shrubs, then trees, and carry impostors to the horizon.

## Alien and stylized plants

Build a credible ecology first and then break one rule. Give each plant a single striking feature on a believable structure, and explain form through its setting: wide crowns in shelter, sparse upright forms in dry wind. Keep albedo luminance between 0.05 and 0.2, keep transmission tinted by the pigment, and limit glow to small organs. Reuse the same placement and grounding.

## Further reading

- [Procedural Grass in Ghost of Tsushima](https://www.youtube.com/watch?v=Ibe1JBF5i5Y)
- [Between Tech and Art: The Vegetation of Horizon Zero Dawn](https://www.youtube.com/watch?v=wavnKZNSYqU)
- [GPU Gems 3: Vegetation Procedural Animation and Shading in Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)
- [Computing alpha mipmaps](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/)
- [Anti-aliased alpha test](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f)
