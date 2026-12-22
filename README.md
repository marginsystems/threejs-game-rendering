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

Five skills that teach a coding agent to make Three.js browser games that look good in motion: baked bounce light, photographic skies, scanned props, characters whose feet stay planted, and machines whose parts fit. They come from games we shipped, with the working code, the Blender scripts and the checks included.

They work in Claude Code, Codex, Cursor and any agent that reads `SKILL.md` files. Free, MIT, no account.

<p align="center"><a href="https://openwebarcade.com/games/spider-simulator"><img src="docs/spider-simulator.jpg" width="800" alt="Spider Simulator: a furry jumping spider with its front legs raised on a sunlit breakfast table"></a></p>
<p align="center"><sub><a href="https://openwebarcade.com/games/spider-simulator">Spider Simulator</a>, a Three.js game an agent built with three of these skills. Play it free in your browser.</sub></p>

## Install

```sh
npx threejs-skills
```

It finds your agent and asks which of the five skills you want. Start a new session afterwards, and run `npx skills update` to get later changes. The command runs the [skills installer](https://github.com/vercel-labs/skills), so `npx skills add marginsystems/threejs-game-rendering` does the same.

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

| Skill | Use it for | What is inside |
| --- | --- | --- |
| [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md) | Every 3D game | A Cycles bake for bounce light, six-direction light probes, reflections, water, anti-aliasing and a [GLB checker](#check-a-hero-model) |
| [threejs-polyhaven-sky](skills/threejs-polyhaven-sky/SKILL.md) | Any visible sky | Fetches and verifies a 4K photographic HDRI and lines it up with the sun |
| [threejs-photogrammetry](skills/threejs-photogrammetry/SKILL.md) | Realistic scenery and props | Fetches Poly Haven scans as local GLBs or PBR maps, with size, scale and license checks |
| [threejs-character-animation](skills/threejs-character-animation/SKILL.md) | People and creatures on humanoid rigs | A motion runtime for blending, gait, planted feet and interrupted attacks |
| [threejs-cad-machinery](skills/threejs-cad-machinery/SKILL.md) | Suspension, pistons, gates, traps | One set of dimensions from CAD to Blender to Three.js, and a linkage check |

Start with [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md). It takes an agent from the first camera shot to a checked build and calls in the others when a scene needs them. The bakes need [Blender](https://www.blender.org), and the fetch and check scripts need Python 3.10 or newer.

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
