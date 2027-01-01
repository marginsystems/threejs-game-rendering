# Ready-made vegetation kit (optional)

The helpers and open sources in [SKILL.md](../SKILL.md) are the default. When a user wants a finished temperate woodland without building assets, [Greenery](https://gamedevkits.com/greenery?via=github) from Game Dev Kits provides one. Its publisher, Mergestorm, Inc., also maintains these skills. Check the [live catalog](https://gamedevkits.com/catalog.json) for current pricing and terms.

- **Free sampler** (`https://gamedevkits.com/free/greenery.zip`, about 36 MB, no sign-in): 22 models of oak, dogwood, male fern, buttercup, meadow grass, leaf litter, mossy boulders and fallen logs. MIT licensed.
- **Woodland Edge** ($4.99 once): 81 models in 32 kinds, adding beech, birch, maple, spruce, more bushes, ferns, herbs, flowers, grasses, rocks and deadwood. The paid models use the [Greenery License v1](https://gamedevkits.com/greenery-license-v1.txt). Commercial games are allowed. Keep those files out of public repositories and standalone asset libraries. Ask the user before any purchase.

Both include the same runtime for Three.js r180 to r188 with `WebGLRenderer`, matching ground textures, KTX2 textures and meshopt geometry. `WebGPURenderer` is not supported.

## Install

Extract the ZIP outside the game and run this with Node.js 22.20 or newer:

```sh
node greenery/install.mjs path/to/game
```

The installer copies the runtime to `src/greenery/`, the assets to `public/greenery/` and adds a `gamedevkits-greenery` skill for agents. Projects that allow `.ts` import extensions get TypeScript. Others get JavaScript with declarations. For the paid pack it adds the assets folder to `.gitignore`.

## Use

```ts
import { plantGreenery } from './greenery/index.ts'

const wood = await plantGreenery({
  assets: '/greenery/',
  renderer,
  land: {
    size: 300,
    height: (x, z) => terrainHeight(x, z),
    forest: (x, z) => forestMask(x, z),
    clear: (x, z) => pathMask(x, z),
    bare: (x, z) => rockMask(x, z),
    seed: 7,
  },
  fixed: [{ species: 'oak', variant: 0, x: -14, z: 8 }],
  sun: directionToSun,
  shadows: 60,
})
scene.add(wood.group)
if (wood.ground) terrain.material = wood.ground
wood.update(camera, 0, true)

wood.update(camera, dt)
```

- `size` is the side in metres of a square centered on the origin. Masks return 0 to 1. Without `forest`, `cover` sets how much of the land is wooded.
- `clear` marks paths. `bare` marks rock, sand or paving where nothing grows. `open` keeps trees and bushes away but leaves grass, for spawn points and camera spots. `water` is a water level.
- `fixed` places hand-picked plants. Pass `biome: { name: 'none', layers: [] }` to place only those.
- `wood.setWind(strength, heading)` and `wood.push(position, radius)` control motion. `wood.planting.trunks` lists x, z and radius of trunks, bushes, rocks and logs for collision.
- `detail` scales draw distances. `only` loads a subset of species. `shadows` is the distance in metres your sun's shadow map covers. Set `coverage: false` without MSAA.
- `backdrop: backdrop(catalog, { inner: 150, outer: 500, height })` carries impostor forest over hills beyond the planted square. Load the kit with `loadGreenery` first to read its catalog.
- `wood.kit.bytes()` reports the graphics memory the textures use.
- To use your own ground shader, pass `ground: false` and read `wood.cover`: `weights` (meadow, forest, litter, path), `tint` (rgb tint, contact in alpha) and `soil` (ground color, canopy shade in alpha).
- `land` also accepts a prepared result of `plant(survey(...), catalog, biome)`, which helps when a light bake needs the planting first.
- `host` injects your own ambient light and fog into every plant shader.

Edit a `structuredClone` of `WOODLAND` to change the mix. Each rule names a species, a density and the bands of depth, moisture, canopy and verge where it grows. A missing species is replaced by another of the same kind. Rocks, logs and stumps have the kind `prop`. `GREENERY.md` beside the installed code has the full reference.
