<p align="center"><a href="https://mergestorm.ai/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=threejs_skills&amp;utm_content=header_logo"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Three.js game development skills</h1>

<p align="center">18 open-source skills for <b>Claude Code</b>, <b>Codex</b> and <b>Cursor</b>, built by <a href="https://mergestorm.ai/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=threejs_skills&amp;utm_content=header_byline">Mergestorm</a>.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/threejs-skills"><img src="https://img.shields.io/npm/v/threejs-skills" alt="threejs-skills version on npm"></a>
  <a href="https://github.com/marginsystems/threejs-game-rendering/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#install"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="#the-skills"><b>Browse all 18</b></a> &nbsp;·&nbsp;
  <a href="#live-demos"><b>Live demos</b></a> &nbsp;·&nbsp;
  <a href="#start-from-a-finished-game"><b>Animations and games</b></a> &nbsp;·&nbsp;
  <a href="#use-the-code-directly"><b>Rendering kit</b></a>
</p>

Camera jittering? Feet sliding across the floor? **[Find a skill by problem and copy its install command](https://mergestorm.ai/threejs-skills?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=skill_picker)** or browse [rendering and motion](#rendering-and-motion) and [gameplay and debugging](#gameplay-and-debugging) below.

## Install

Run the installer in your game project with **Node.js 22.20.0 or newer**.

```sh
npx threejs-skills
```

Preview the GitHub catalog without installing any skills.

```sh
npx threejs-skills --list
```

To install a single skill, use its name from [the catalog](#the-skills). This example selects the performance skill for Codex.

```sh
npx threejs-skills --skill threejs-performance --agent codex
```

For Claude Code or Cursor, use `--agent claude-code` or `--agent cursor`. Add `--global` for all projects. Start a new agent session and try this prompt.

> Use $threejs-performance to find out why rain slows down my game. Count draw calls across the reflection and main passes. Keep resolution and anti-aliasing fixed.

[Other install options and updates](#other-install-options-and-updates) · [Use the code directly](#use-the-code-directly)

<p align="center"><a href="https://openwebarcade.com/games/spider-simulator"><img src="docs/spider-simulator.jpg" width="800" alt="Spider Simulator: a furry jumping spider with its front legs raised on a sunlit breakfast table"></a></p>
<p align="center"><sub><a href="https://openwebarcade.com/games/spider-simulator">Spider Simulator</a>, a Three.js game an agent built with three of these skills. Play it free in your browser.</sub></p>

What happens if you swat the spider mid-jump? It used to land on the table still tilted at its jumping angle. [Vortex caught the bug in code review](https://github.com/marginsystems/spider-simulator/pull/8#discussion_r5014053922). [Get free pull request reviews for your open-source game](https://mergestorm.ai/open-source?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=spider_review).

## Start from a finished game

**[Check a GLB for animation clips](https://marginsystems.github.io/threejs-game-rendering/example/glb-animation-checker/)** when `gltf.animations` comes back empty. Compare the Stride character with its separate walk clip, then inspect the meshes, joints and clips in your own GLB or VRM. Your file stays in the browser.

**[<img src="docs/game-dev-kits.svg" width="16" height="16" alt=""> Try your own character in Game Dev Kits](https://gamedevkits.com/your-character?via=github)**. Pick a rigged humanoid GLB, VRM or FBX. Walk, run and turn for free on your device. The optional [Movement pack](https://gamedevkits.com/animations?via=github#movement) costs **$4.99 once** and lets you export a GLB with 12 fitted clips.

**[<img src="docs/npm.svg" width="16" height="16" alt=""> Search human motion clips with npx](https://www.npmjs.com/package/threejs-skills)**. The [Game Dev Kits directory](skills/threejs-character-animation/references/human-motion.json) lists the free sample, the two ready-made rigs and custom exports. The command prints JSON without installing any skills or sending a character anywhere.

```sh
npx threejs-skills --find-motion --free walk run
npx threejs-skills --find-motion --custom turn run-stop
```

Each result must match every requested action. Use the exact names returned by the search in Three.js. For example, the two ready-made GLBs use `RunStop` and fitted exports use `Run_Stop`. The $4.99 purchase covers both. Check the [live catalog](https://gamedevkits.com/catalog.json) for current prices.

**[Check a running stop on the Ranger](https://gamedevkits.com/animations?via=github#motion)**. Choose **Side**, press **Run**, then press **Stop** and step through the last stride with the next-frame button. You can also steer with `WASD`, hold `Shift` to sprint and press `E` near the crate, door or bench. Does the planted boot stay put on the cobblestones? Compare the [free Ranger ZIP](https://gamedevkits.com/free/ranger.zip) with your own controller using the [Three.js character animation guide](https://gamedevkits.com/guides/threejs-character-animation?via=github).

For quadrupeds, [steer a wolf in 3D Creatures](https://gamedevkits.com/creatures?via=github) ($4.99). The [Game Dev Kits bundle](https://gamedevkits.com/?via=github#offer) includes both packs plus the full Hero Motion controller source and editable movement clips in one GLB for $29. For trees and grass, [walk through Greenery](https://gamedevkits.com/greenery?via=github). Its sampler is free and the full woodland pack costs $4.99, sold separately. See the [pack index](https://gamedevkits.com/llms.txt) for details.

<details>
<summary><img src="docs/github.svg" width="16" height="16" alt=""> More free game source on GitHub</summary>

Browse [racing](https://github.com/marginsystems/racing-game-starter), [platformer](https://github.com/marginsystems/platformer-game-starter), [survival](https://github.com/marginsystems/survival-game-starter), [puzzle](https://github.com/marginsystems/puzzle-game-starter), [shooter](https://github.com/marginsystems/shooter-game-starter) and [tower defense](https://github.com/marginsystems/tower-defense-game-starter).

</details>

## The skills

Pick the row that matches the problem. Each name opens the full instructions in `SKILL.md`. If the camera stutters, start with [the game loop](skills/threejs-game-loop/SKILL.md) for local movement, [multiplayer sync](skills/threejs-multiplayer-sync/SKILL.md) for remote players or [performance](skills/threejs-performance/SKILL.md) if the entire frame slows down.

### Every game starts here

| Skill | Use it for | What is inside |
| --- | --- | --- |
| [threejs-strict-typescript](skills/threejs-strict-typescript/SKILL.md) | The first commit of every game, and moving a JavaScript game to TypeScript | One small running game to copy, with an `AGENTS.md`, tests and a CI that fails on `any`, switched-off rules, comments, files over 1,000 lines, circular imports, unused and copied code |

### Rendering and motion

| Skill | Use it for | What is inside |
| --- | --- | --- |
| [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md) | Lighting, reflections and edge quality | A Cycles bake for bounce light, six-direction light probes, reflections, water, anti-aliasing and a [GLB checker](#check-a-hero-model) |
| [threejs-polyhaven-sky](skills/threejs-polyhaven-sky/SKILL.md) | Any visible sky | Fetches and verifies a 4K photographic HDRI and lines it up with the sun |
| [threejs-photogrammetry](skills/threejs-photogrammetry/SKILL.md) | Realistic scenery and props | Fetches Poly Haven scans as local GLBs or PBR maps, with size, scale and license checks |
| [threejs-vegetation](skills/threejs-vegetation/SKILL.md) | Trees, bushes and grass that look fake or pasted on | Real leaf assets, calibrated color, ecological placement, shared ground, wind and LOD, with TypeScript helpers for scattering and shading |
| [threejs-scene-reconstruction](skills/threejs-scene-reconstruction/SKILL.md) | Walking through reconstructed Blender scenes | Inspect a SceneAnything file, export a labeled GLB, match the camera and lighting, and build collision geometry |
| [threejs-simready](skills/threejs-simready/SKILL.md) | Manufactured props from NVIDIA SimReady | Search the catalog, verify a USD package and convert warehouse props to PBR GLBs in Blender |
| [threejs-character-animation](skills/threejs-character-animation/SKILL.md) | People who walk, run, strafe and turn | Movement generated from code with planted feet and joint limits, five code-built characters, and a clip runtime for attacks |
| [threejs-contact-rigging](skills/threejs-contact-rigging/SKILL.md) | Hands sliding off a prop during a carry | Place one or both hands with inverse kinematics and measure how far each palm moves from its grip |
| [threejs-cad-machinery](skills/threejs-cad-machinery/SKILL.md) | Suspension, pistons, gates, traps | One set of dimensions from CAD to Blender to Three.js, and a linkage check |

To fill a bare terrain with plants, try this prompt.

> Use $threejs-vegetation to add a temperate wood beside this trail. Keep the trail clear, gather bushes along the forest edge and blend the grass into the ground. Show me one view into the sun and check a 50 m walk for popping.

To turn a reconstructed street into a level, try this prompt.

> Use $threejs-scene-reconstruction on street.blend. Show me which materials lose detail in the GLB, match the storefront view in Three.js and make the sidewalk walkable. Check that the player stops at the railing.

Try these two skills together on a warehouse task.

> Use $threejs-simready to convert the black plastic storage crate. Check its dimensions and record the asset credits. Then use $threejs-contact-rigging to keep both palms on the solid panels below the handles. Measure the largest gap in millimetres as the worker starts walking and stops.

The [skills guide](https://mergestorm.ai/threejs-skills?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=rendering_guide) includes install commands. The bakes use [Blender](https://www.blender.org). The fetch and check scripts require Python 3.10 or newer. The SimReady and scene reconstruction converters each pin their own Blender and Python versions.

### Loading

| Skill | Use it for | What is inside |
| --- | --- | --- |
| [threejs-fast-loading](skills/threejs-fast-loading/SKILL.md) | Loading screens that freeze and first visits that take too long | A checker for oversized pictures and blocking code, a tool that measures a first visit, and TypeScript helpers for bars, shaders and uploads |

The checker needs Node and nothing else. Point it at your game.

```sh
node skills/threejs-fast-loading/scripts/check-loading.ts ../my-game
```

> Use $threejs-fast-loading to find out why my loading bar stops at 90%. Measure a first visit at 50 Mbit/s before and after each fix, and tell me the longest time the picture stood still.

### Gameplay and debugging

Each of these seven skills includes two TypeScript examples, common mistakes and a check you can adapt. The game links open the original lines at the exact revision.

| Skill | Use it when | Code examples |
| --- | --- | --- |
| [threejs-game-loop](skills/threejs-game-loop/SKILL.md) | The follow camera jumps between fixed ticks or gameplay speeds up at 144 Hz. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/src/camera/crash-shot.test.ts#L25-L31) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/main.ts#L645-L649) |
| [threejs-performance](skills/threejs-performance/SKILL.md) | Reflections or post-processing add draw calls and drop the frame rate. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/perf/perf-start.ts#L123-L127) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/world/traffic-view.ts#L228) |
| [threejs-asset-loading](skills/threejs-asset-loading/SKILL.md) | Spawning a model repeats a GLB download or a failed load blocks retries. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/src/world/gltf-cache.ts#L25-L26) · [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/render/character-library.ts#L177-L181) |
| [threejs-input-handling](skills/threejs-input-handling/SKILL.md) | Keyboard taps vanish, a gamepad button fires twice or pointer input sticks. | [Wreckline](https://github.com/marginsystems/wreckline/blob/ca537e07747a370ec9ad19ffab9ba8e79bf15efb/src/input.ts#L42-L47) · [Rainline](https://github.com/marginsystems/rainline/blob/cd2152cc37e4f3c9c0d039bfb8f33a7425201534/src/input.ts#L143-L145) |
| [threejs-multiplayer-sync](skills/threejs-multiplayer-sync/SKILL.md) | Remote players lurch when network snapshots arrive in bursts. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/src/render/other-track.ts#L75-L80) · [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/net/remote-interp.ts#L274-L275) |
| [threejs-physics-collisions](skills/threejs-physics-collisions/SKILL.md) | Vehicles overlap, bounce twice or take damage every tick in a Rapier contact. | [Coastline](https://github.com/marginsystems/coastline/blob/661e7f633ba840782b616527d1388d2b79db6a91/sim/world/vehicle-contact.ts#L81-L87) · [Wreckline](https://github.com/marginsystems/wreckline/blob/ca537e07747a370ec9ad19ffab9ba8e79bf15efb/sim/arena.ts#L265-L268) |
| [threejs-debugging](skills/threejs-debugging/SKILL.md) | A seeded replay diverges or the view disagrees with the simulation. | [The Lost Storm](https://github.com/marginsystems/the-lost-storm/blob/6c46f847998bb32af20def84cd167616d8c031bb/sim/rl/replayer.test.ts#L31-L37) · [BOOTH 9](https://github.com/marginsystems/booth-9/blob/dbcd135912e46f647ad49a12f666e0adabdff38c/tests/stream-features.test.ts#L107-L111) |

> Use $threejs-input-handling to find out why a quick tap sometimes disappears. Check a frame with no simulation ticks followed by one with three.

## Live demos

| [After rain](https://marginsystems.github.io/threejs-game-rendering/example/) | [Stride](https://marginsystems.github.io/threejs-game-rendering/example/motion/) | [CR-07 suspension lab](https://marginsystems.github.io/threejs-game-rendering/example/suspension/) |
| --- | --- | --- |
| [![Glossy spheres reflected in a rain puddle](docs/demo-rain.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/) | [![A ranger in a green hood walking over a grid, with a ring under the planted foot](docs/demo-stride.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/motion/) | [![A wheel on a swing axle with two coilovers and numbered joints](docs/demo-suspension.jpg)](https://marginsystems.github.io/threejs-game-rendering/example/suspension/) |
| Pause the camera and tap the puddle twice. The ripples cross and bend the reflections. | Pick **Foot view** and **0.5×**, then switch foot planting off and on. [Controls and credits](example/motion/README.md) | Cycle the axle, steer at full compression, and set the wheel to **Ghost**. [Controls and CAD source](example/suspension/README.md) |

For local demos, run `npm ci` followed by `npm run demo`, then open `http://127.0.0.1:41973/example/`, `/example/motion/` or `/example/suspension/`.

## Testing on NVIDIA GPUs

Replay the same turn before and after tuning wet-road reflections. Keep traffic, resolution and anti-aliasing fixed. Compare frame times, then check screenshots from the same point in each run. You should still see the cars reflected in the road and the headlights lighting up the pavement.

You can run this check locally. [Our Rainline walkthrough](https://mergestorm.ai/blog/threejs-cloud-gpu-testing?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=gpu_testing) shows how a coding agent uses MCP to run both builds in Chrome on an NVIDIA L4 through Mergestorm Cloud. Cloud GPU access is limited to approved accounts.

## Games behind the skills

| Game | Connection | Play |
| --- | --- | --- |
| [Spider Simulator](https://github.com/marginsystems/spider-simulator) | Built with the rendering, sky and photogrammetry skills. [How it was made](https://mergestorm.ai/blog/threejs-game-built-with-agent-skills?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=spider_story) | [Open Web Arcade](https://openwebarcade.com/games/spider-simulator) |
| [Cockroach Simulator](https://github.com/marginsystems/cockroach-simulator) | The rendering kit was taken out of this game | [Open Web Arcade](https://cockroach-simulator.openwebarcade.com/) |
| [The Lost Storm](https://github.com/marginsystems/the-lost-storm) | Its motion runtime is the character animation skill | [theloststorm.com](https://theloststorm.com/play/) |
| [Caldera Run](https://github.com/marginsystems/caldera-run) | Its suspension is the CAD machinery example | [playcalderarun.com](https://playcalderarun.com/) |

Made a game with these skills? [Share it in an issue](https://github.com/marginsystems/threejs-game-rendering/issues/new) with a playable link and tell us which skill helped.

## Other install options and updates

`npx threejs-skills` runs the [skills installer](https://github.com/vercel-labs/skills) against the current GitHub repository. The equivalent command is `npx skills add marginsystems/threejs-game-rendering`. Run `npx skills update` to update installed skills. Use `npx threejs-skills --help` to see the names bundled with your npm version.

### Claude Code plugin

```text
/plugin marketplace add marginsystems/threejs-game-rendering
/plugin install threejs-skills@mergestorm
```

Update the plugin from `/plugin`.

### Manual install for Codex

Copy the skill folders into your Codex skills directory. The following leaves existing copies in place.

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

For project defaults, copy the relevant guidance from [AGENTS.md](AGENTS.md) and adjust the paths for your project.

## Use the code directly

For runtime imports, install the npm package alongside Three.js 0.180.x.

```sh
npm install threejs-skills three@0.180
```

The [integration guide](KIT.md) covers copying the [Three.js modules](src), baking your own scene with [Blender](blender) and running the shaders in your game. The [lighting recipe](skills/threejs-game-rendering/references/lighting.md) explains the bake, the probe math and the shader side. The [camera and water guide](skills/threejs-game-rendering/references/optics.md) covers reflections, waves and anti-aliasing.

For characters, [generate walking and running from code](skills/threejs-character-animation/references/code-driven.md) with the `/locomotion` and `/people` exports. For clips, use [The Lost Storm's animation runtime](skills/threejs-character-animation/references/runtime.md). Copy [the JS modules and license](skills/threejs-character-animation/assets/motion) or use the package's `/motion` export. For a carried object, import `createGrip` and `sampleContact` from `threejs-skills/contact`. See [the contact rigging guide](skills/threejs-contact-rigging/SKILL.md) for the order of the animation and grip updates.

## Check a hero model

Run this from the repository root with [uv](https://docs.astral.sh/uv/), or with Python 3.10+ and Pillow.

```sh
uv run skills/threejs-game-rendering/scripts/check_glb.py player.glb
```

It reads the PNG, JPEG and WebP image sizes and material bindings inside a GLB, and KTX2 header sizes without transcoding. Exit 0 means the requested bindings and sizes passed, 1 means review the material or image, and 2 means invalid input. Use `--material 0` to check one surface. Inspect the rendered material too. A blank normal map can pass a size check.

## Built by Mergestorm

<a href="https://mergestorm.ai/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=threejs_skills&amp;utm_content=footer_logo"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="72" align="left" alt="Mergestorm logo"></picture></a>

We use these skills in our own games and update them as we learn. [Mergestorm](https://mergestorm.ai/?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=footer_brand) reviews pull requests in this repository and lands changes on `main`. [Try Vortex for free on a public GitHub repository](https://mergestorm.ai/open-source?utm_source=github&utm_medium=readme&utm_campaign=threejs_skills&utm_content=footer_review).

<br clear="left">

## License

[MIT](LICENSE) © Margin Systems. The Mergestorm name and logo are not covered by that license. Game assets keep their own licenses. The [Cockroach Simulator credits](https://github.com/marginsystems/cockroach-simulator/blob/main/public/credits.txt) document the original example.

The TypeScript excerpts above share the [MIT license](LICENSE). Rainline and Coastline © 2026 Rainline contributors. The Lost Storm © 2026 The Lost Storm contributors. Wreckline and BOOTH 9 © 2026 Margin Systems.
