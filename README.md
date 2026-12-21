# Three.js Game Rendering

A reusable rendering kit and installable agent skill for making Three.js browser games look sharp in motion. Based on [Cockroach Simulator](https://cockroach-simulator.openwebarcade.com/), a street crossing photographed from insect height.

## Run the rendering kit

Run `npm ci` and `npm run demo`, then open [the interactive reflection study](http://127.0.0.1:41973/example/). Use [the integration guide](KIT.md) to copy the [Three.js modules](src), bake your own scene with [Blender](blender) and run the shaders in your game.

## Agent workflow

Start with [the workflow](skills/threejs-game-rendering/SKILL.md). It walks an agent from the first camera shot to a verified build. The [lighting recipe](skills/threejs-game-rendering/references/lighting.md) explains the Cycles bake, six-direction probe math, storage and shader integration. The [camera and water guide](skills/threejs-game-rendering/references/optics.md) covers reflections, wave interference and anti-aliasing.

## Install in Codex

Clone the repository and copy the self-contained skill to an unused skill directory.

```sh
git clone https://github.com/marginsystems/threejs-game-rendering.git
cd threejs-game-rendering
dest="${CODEX_HOME:-$HOME/.codex}/skills/threejs-game-rendering"
mkdir -p "$(dirname "$dest")"
test ! -e "$dest" && cp -R skills/threejs-game-rendering "$dest"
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
