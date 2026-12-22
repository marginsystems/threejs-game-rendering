# Three.js Game Rendering

A reusable rendering kit and five installable agent skills for making Three.js browser games look sharp in motion. Based on [Cockroach Simulator](https://cockroach-simulator.openwebarcade.com/), a street crossing photographed from insect height.

## Try the live demos

- **[After rain](https://marginsystems.github.io/threejs-game-rendering/example/)** — Pause the camera and tap the puddle twice to see the ripples intersect and distort the reflections.
- **[Stride](https://marginsystems.github.io/threejs-game-rendering/example/motion/)** — Start **Auto loop** at **0.5×** and switch to **Foot view**. Toggle blending and foot planting to compare the Quaternius Ranger’s steps. [Controls and credits](example/motion/README.md)
- **[CR-07 suspension lab](https://marginsystems.github.io/threejs-game-rendering/example/suspension/)** — Cycle Caldera Run’s swing axle, steer at full compression and switch to **Ghost** to see the coilovers behind the wheel. [Controls and CAD source](example/suspension/README.md)

## Run the demos locally

Run `npm ci` and `npm run demo`, then open `http://127.0.0.1:41973/example/`, `http://127.0.0.1:41973/example/motion/` or `http://127.0.0.1:41973/example/suspension/`. Use the [integration guide](KIT.md) to copy the [Three.js modules](src), bake your own scene with [Blender](blender) and run the shaders in your game.

## Animate a character

Use [The Lost Storm’s animation runtime](skills/threejs-character-animation/references/runtime.md) for interruptible blending, foot planting, gait phase and braking. Copy [the JS modules and license](skills/threejs-character-animation/assets/motion) or use the package’s `/motion` export. Run `npm test` for the movement tests.

## Agent workflow

| Skill | When to use it |
| --- | --- |
| [Three.js game rendering](skills/threejs-game-rendering/SKILL.md) | Every 3D game. Bake the scene and check materials, reflections and edge stability. |
| [Poly Haven skies](skills/threejs-polyhaven-sky/SKILL.md) | Every visible atmospheric sky. Fetch and verify a 4K photographic HDRI, including for windows and reflections. |
| [Photogrammetry](skills/threejs-photogrammetry/SKILL.md) | For realistic scenery and props. Prepare Poly Haven rocks, terrain, trees, asphalt and other scanned assets as local GLBs or PBR maps. |
| [Character animation](skills/threejs-character-animation/SKILL.md) | Combine Mixamo takes, fit Quaternius clips and blend starts, stops, gaits and interrupted attacks. |
| [CAD machinery](skills/threejs-cad-machinery/SKILL.md) | When moving parts must fit together. Follow Caldera Run from CAD to Blender to Three.js and check a two-bar linkage. |

Start with [the workflow](skills/threejs-game-rendering/SKILL.md). It walks an agent from the first camera shot to a verified build. The [lighting recipe](skills/threejs-game-rendering/references/lighting.md) explains the Cycles bake, six-direction probe math, storage and shader integration. The [camera and water guide](skills/threejs-game-rendering/references/optics.md) covers reflections, wave interference and anti-aliasing.

## Install in Codex

Clone the repository and copy the skills you want. This loop skips existing installations.

```sh
git clone https://github.com/marginsystems/threejs-game-rendering.git
cd threejs-game-rendering
root="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$root"
for skill in threejs-game-rendering threejs-polyhaven-sky threejs-photogrammetry threejs-cad-machinery threejs-character-animation; do
  if [ ! -e "$root/$skill" ]; then
    cp -R "skills/$skill" "$root/$skill"
  fi
done
```

Start a fresh session. Try this prompt.

> Use $threejs-game-rendering to light my Three.js game. Audit the player GLB, show how sunlight and shade change across the route, and check reflections and thin edges while moving the camera. Report measurements and any unverified steps.

For a project default, add the rendering section of [AGENTS.md](AGENTS.md) to your project instructions and point the skill path at your installed copy. Other agents can read the Markdown directly. Installation adds instructions and an inspection tool. Your game still owns its renderer, asset pipeline and baked data.

## Check a hero model

From the repository root, run the following with [uv](https://docs.astral.sh/uv/) or use Python 3.10+ with Pillow installed.

```sh
uv run skills/threejs-game-rendering/scripts/check_glb.py player.glb
```

The checker inspects embedded PNG, JPEG and WebP image sizes and material bindings in a GLB. It reports KTX2 header dimensions without transcoding. Exit 0 means the requested bindings and sizes passed, 1 means review the material or image, and 2 means invalid input. Use `--material 0` to isolate a hero surface. Inspect the rendered material too. A blank normal map can pass a size check.

MIT © Margin Systems. The linked [game source and asset credits](https://github.com/marginsystems/cockroach-simulator/blob/main/public/credits.txt) document the original example. Game assets are separate and retain their own licenses.
