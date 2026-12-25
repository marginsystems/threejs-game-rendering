<p align="center"><a href="https://mergestorm.ai"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Three.js skills for AI agents</h1>

<p align="center"><b>Built by <a href="https://mergestorm.ai">Mergestorm</a></b>, the software factory for AI agents.</p>

<p align="center"><a href="https://www.npmjs.com/package/threejs-skills"><img src="https://img.shields.io/npm/v/threejs-skills" alt="threejs-skills version on npm"></a></p>

<p align="center">
  <a href="#install"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="#live-demos"><b>Live demos</b></a> &nbsp;·&nbsp;
  <a href="https://mergestorm.ai/threejs-skills"><b>Guide</b></a> &nbsp;·&nbsp;
  <a href="https://mergestorm.ai/blog/threejs-game-built-with-agent-skills"><b>How we built a game with them</b></a>
</p>

Twelve skills for building Three.js browser games with a coding agent. Start with [rendering and motion](#rendering-and-motion) for baked lighting, photographic skies, scanned props, characters and machinery. Use [gameplay and debugging](#gameplay-and-debugging) to fix a jittery camera, a missed button press or a collision that scores twice. Each skill draws on code from games we shipped.

They work in Claude Code, Codex, Cursor and any agent that reads `SKILL.md` files. Free, MIT, no account.

<p align="center"><a href="https://openwebarcade.com/games/spider-simulator"><img src="docs/spider-simulator.jpg" width="800" alt="Spider Simulator: a furry jumping spider with its front legs raised on a sunlit breakfast table"></a></p>
<p align="center"><sub><a href="https://openwebarcade.com/games/spider-simulator">Spider Simulator</a>, a Three.js game an agent built with three of these skills. Play it free in your browser.</sub></p>

## Install

```sh
npx threejs-skills
```

It finds your agent and asks which skills you want. Start a new session afterwards, and run `npx skills update` to get later changes. The command runs the [skills installer](https://github.com/vercel-labs/skills), so `npx skills add marginsystems/threejs-game-rendering` does the same.

**As a Claude Code plugin**, which can be updated from `/plugin`:

```
/plugin marketplace add marginsystems/threejs-game-rendering
/plugin install threejs-skills@mergestorm
```

**In a game**, to import the rendering and movement code or to pin a version. [KIT.md](KIT.md) shows how to use it.

```sh
npm install threejs-skills three@0.180
```

**By hand**, for Codex or any agent with a skills folder. Existing copies are left alone.

```sh
git clone https://github.com/marginsystems/threejs-game-rendering.git
cd threejs-game-rendering
root="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$root"
for skill in skills/*/; do
  name="$(basename "$skill")"
  [ -e "$root/$name" ] || cp -R "skills/$name" "$root/$name"
done
```

Then ask for something:

> Use the threejs-game-rendering skill to light my Three.js game. Audit the player GLB, show how sunlight and shade change across the route, and check reflections and thin edges while moving the camera. Report measurements and any unverified steps.

To make it the default for a project, copy the rendering section of [AGENTS.md](AGENTS.md) into your own instructions file.

## The skills

### Rendering and motion

| Skill | Use it for | What is inside |
| --- | --- | --- |
| [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md) | Every 3D game | A Cycles bake for bounce light, six-direction light probes, reflections, water, anti-aliasing and a [GLB checker](#check-a-hero-model) |
| [threejs-polyhaven-sky](skills/threejs-polyhaven-sky/SKILL.md) | Any visible sky | Fetches and verifies a 4K photographic HDRI and lines it up with the sun |
| [threejs-photogrammetry](skills/threejs-photogrammetry/SKILL.md) | Realistic scenery and props | Fetches Poly Haven scans as local GLBs or PBR maps, with size, scale and license checks |
| [threejs-character-animation](skills/threejs-character-animation/SKILL.md) | People and creatures on humanoid rigs | A motion runtime for blending, gait, planted feet and interrupted attacks |
| [threejs-cad-machinery](skills/threejs-cad-machinery/SKILL.md) | Suspension, pistons, gates, traps | One set of dimensions from CAD to Blender to Three.js, and a linkage check |

Start with [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md). It takes an agent from the first camera shot to a checked build and calls in the others when a scene needs them. The bakes need [Blender](https://www.blender.org), and the fetch and check scripts need Python 3.10 or newer.

### Gameplay and debugging

Pick a symptom and give the agent the smallest example that reproduces it. Each skill includes two TypeScript excerpts, common mistakes and a check you can adapt. The game links open the exact lines in the original source.

| Skill | Use it when | Code examples |
| --- | --- | --- |
| [threejs-game-loop](skills/threejs-game-loop/SKILL.md) | The follow camera jumps between ticks or gameplay speeds up on faster displays. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/src/camera/crash-shot.test.ts#L25-L31) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/main.ts#L645-L649) |
| [threejs-performance](skills/threejs-performance/SKILL.md) | A reflection or post-processing pass pushes the frame over budget. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/perf/perf-start.ts#L123-L127) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/world/traffic-view.ts#L228) |
| [threejs-asset-loading](skills/threejs-asset-loading/SKILL.md) | Spawns start duplicate downloads or a failed GLB blocks retries. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/src/world/gltf-cache.ts#L25-L26) · [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/render/character-library.ts#L177-L181) |
| [threejs-input-handling](skills/threejs-input-handling/SKILL.md) | Quick taps vanish, controls stick or a button fires twice. | [Wreckline](https://github.com/marginsystems/wreckline/blob/ca537e07747a370ec9ad19ffab9ba8e79bf15efb/src/input.ts#L42-L47) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/input.ts#L143-L145) |
| [threejs-multiplayer-sync](skills/threejs-multiplayer-sync/SKILL.md) | Remote players lurch when updates arrive in bursts. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/render/other-track.ts#L75-L80) · [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/net/remote-interp.ts#L274-L275) |
| [threejs-physics-collisions](skills/threejs-physics-collisions/SKILL.md) | Vehicles overlap, bounce twice or take damage every tick. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/sim/world/vehicle-contact.ts#L81-L87) · [Wreckline](https://github.com/marginsystems/wreckline/blob/ca537e07747a370ec9ad19ffab9ba8e79bf15efb/sim/arena.ts#L265-L268) |
| [threejs-debugging](skills/threejs-debugging/SKILL.md) | A bug disappears on replay or the view disagrees with the simulation. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/sim/rl/replayer.test.ts#L31-L37) · [BOOTH 9](https://github.com/marginsystems/booth-9/blob/dbcd135912e46f647ad49a12f666e0adabdff38c/tests/stream-features.test.ts#L107-L111) |

> Use $threejs-input-handling to find out why a quick tap sometimes disappears. Check a frame with no simulation ticks followed by one with three.

## Live demos

| [After rain](https://marginsystems.github.io/threejs-game-rendering/example/) | [Stride](https://marginsystems.github.io/threejs-game-rendering/example/motion/) | [CR-07 suspension lab](https://marginsystems.github.io/threejs-game-rendering/example/suspension/) |
| --- | --- | --- |
| [![Glossy spheres reflected in a rain puddle](docs/demo-rain.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/) | [![A ranger in a green hood walking over a grid, with a ring under the planted foot](docs/demo-stride.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/motion/) | [![A wheel on a swing axle with two coilovers and numbered joints](docs/demo-suspension.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/suspension/) |
| Pause the camera and tap the puddle twice. The ripples cross and bend the reflections. | Pick **Foot view** and **0.5×**, then switch foot planting off and on. [Controls and credits](example/motion/README.md) | Cycle the axle, steer at full compression, and set the wheel to **Ghost**. [Controls and CAD source](example/suspension/README.md) |

To run them locally: `npm ci`, `npm run demo`, then open `http://127.0.0.1:41973/example/`, `/example/motion/` or `/example/suspension/`.

## Games behind the skills

| Game | Connection | Play |
| --- | --- | --- |
| [Spider Simulator](https://github.com/marginsystems/spider-simulator) | Built with the rendering, sky and photogrammetry skills. [How it was made](https://mergestorm.ai/blog/threejs-game-built-with-agent-skills) | [Open Web Arcade](https://openwebarcade.com/games/spider-simulator) |
| [Cockroach Simulator](https://github.com/marginsystems/cockroach-simulator) | The rendering kit was taken out of this game | [Open Web Arcade](https://cockroach-simulator.openwebarcade.com/) |
| [The Lost Storm](https://github.com/marginsystems/the-lost-storm) | Its motion runtime is the character animation skill | [theloststorm.com](https://theloststorm.com/play/) |
| [Caldera Run](https://github.com/marginsystems/caldera-run) | Its suspension is the CAD machinery example | [playcalderarun.com](https://playcalderarun.com/) |

Made something with them? Open an issue with a link and we will add it.

## Use the code directly

The [integration guide](KIT.md) covers copying the [Three.js modules](src), baking your own scene with [Blender](blender) and running the shaders in your game. The [lighting recipe](skills/threejs-game-rendering/references/lighting.md) explains the bake, the probe math and the shader side. The [camera and water guide](skills/threejs-game-rendering/references/optics.md) covers reflections, waves and anti-aliasing.

For characters, use [The Lost Storm's animation runtime](skills/threejs-character-animation/references/runtime.md). Copy [the JS modules and license](skills/threejs-character-animation/assets/motion) or use the package's `/motion` export.

## Check a hero model

Run this from the repository root with [uv](https://docs.astral.sh/uv/), or with Python 3.10+ and Pillow:

```sh
uv run skills/threejs-game-rendering/scripts/check_glb.py player.glb
```

It reads the PNG, JPEG and WebP image sizes and material bindings inside a GLB, and KTX2 header sizes without transcoding. Exit 0 means the requested bindings and sizes passed, 1 means review the material or image, and 2 means invalid input. Use `--material 0` to check one surface. Look at the rendered material too: a blank normal map can pass a size check.

## Built by Mergestorm

<a href="https://mergestorm.ai"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="72" align="left" alt="Mergestorm logo"></picture></a>

We use these skills in our own games and update them as we learn. [Mergestorm](https://mergestorm.ai) is a cloud software factory for AI agents: it reviews every pull request to this repository and lands it on `main`. It does the same for your agents' work, and it is [free for open source](https://mergestorm.ai/open-source).

<br clear="left">

## License

[MIT](LICENSE) © Margin Systems. The Mergestorm name and logo are not covered by that license. Game assets keep their own licenses. The [Cockroach Simulator credits](https://github.com/marginsystems/cockroach-simulator/blob/main/public/credits.txt) document the original example.

The TypeScript excerpts above share the [MIT license](LICENSE). Rainline and Coastline © 2026 Rainline contributors. The Lost Storm © 2026 The Lost Storm contributors. Wreckline and BOOTH 9 © 2026 Margin Systems.
