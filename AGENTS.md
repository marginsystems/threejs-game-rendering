# Three.js browser game rendering

Use [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md) for every Three.js game and rendering change. Read the relevant references before implementing. Preserve the art direction and verify quality from the actual gameplay camera.

**Required for every game:** start from the one starter in [threejs-strict-typescript](skills/threejs-strict-typescript/SKILL.md) and keep its checks: strict TypeScript in every script, test and tool, lint that rejects `any` and switched-off rules, no comments in the code, a root `AGENTS.md`, and a CI that fails source files over 1,000 lines, circular imports, unused code and copied code.

- Whenever an atmospheric sky is visible, use [threejs-polyhaven-sky](skills/threejs-polyhaven-sky/SKILL.md) and a locally bundled 4K Poly Haven panorama. Space scenes without an atmosphere may use a separate backdrop.
- For realistic terrain, photo-based surfaces and scanned props use [threejs-photogrammetry](skills/threejs-photogrammetry/SKILL.md). Prefer Poly Haven scans, verify physical scale, PBR channels and clearances, and bundle assets with provenance.
- For trees, bushes, grass and other greenery use [threejs-vegetation](skills/threejs-vegetation/SKILL.md). Start from photographic leaf assets, calibrate albedo, place plants by ecology, share one cover map between plants and ground, and check for popping in motion.
- For reconstructed Blender scenes use [threejs-scene-reconstruction](skills/threejs-scene-reconstruction/SKILL.md). Check the reference camera, preserve object labels, rebuild unsupported materials and test a route against separate collision geometry.
- For manufactured props from NVIDIA's USD catalog, use [threejs-simready](skills/threejs-simready/SKILL.md). Check the selected package's license and contents before conversion. Verify the final GLB's dimensions, materials and collision shape and ship asset credits separately from the code license.
- For articulated mechanisms whose travel and fit matter, use [threejs-cad-machinery](skills/threejs-cad-machinery/SKILL.md) to share pivots across CAD, Blender, Three.js and physics and check clearances throughout travel.
- For Three.js people, use [threejs-character-animation](skills/threejs-character-animation/SKILL.md). Generate walking, running, strafing and turning with its [code-driven locomotion](skills/threejs-character-animation/references/code-driven.md), based on the [measured gait table](skills/threejs-character-animation/references/gait.md), and run its checks for foot sliding, joint snapping and loop continuity. For attacks and acting reuse its [clip runtime](skills/threejs-character-animation/references/runtime.md). Combine compatible Mixamo takes on the same selected character or use Quaternius characters with matching Universal Animation Library exports. Avoid MakeHuman/MPFB as a bridge. Verify rig fit, acceleration, planted stops, interrupted blends and weapon contact.
- When an independently moving prop drives one or both hands, use [threejs-contact-rigging](skills/threejs-contact-rigging/SKILL.md) after blending the base animation. Place grip targets on the final mesh, check arm reach and measure palm drift against prop-local targets through the full movement. Keep gait, foot planting and hand-driven weapon sockets in character animation.
- Use bounce lighting and dynamic lighting in every 3D game. Combine baked indirect light and directional probes with live light and shadows. When a light changes, update its local bounce response too. Check for double counting and residual glow with the source off.
- Check hero GLBs for base color (at least 1024 × 1024), normal and roughness maps. Target 1K or better for all three. Verify material response and asset licenses.
- Bake static diffuse lighting in Blender Cycles. Capture ±X, ±Y, ±Z lighting for moving objects, ship the volumes and sample them in world space. Rebuild affected data after scene or light changes.
- Match HDR lighting, live shadows and contact shadows. Keep the main and reflected views sharp through post-processing. Use 4× MSAA or equivalent. For water, verify moving reflections and interacting waves.
- Start playtests muted before launch. Check the build in motion at intended resolution and report evidence and gaps.

## Gameplay and debugging

Choose a skill by the symptom. Check where the problem starts before changing a system that only displays it.

- For camera jitter or movement that depends on refresh rate, use [threejs-game-loop](skills/threejs-game-loop/SKILL.md). When only remote players jump, use [threejs-multiplayer-sync](skills/threejs-multiplayer-sync/SKILL.md).
- For a slow frame, count work across passes with [threejs-performance](skills/threejs-performance/SKILL.md). For duplicate GLB requests or shared materials changing between spawns, use [threejs-asset-loading](skills/threejs-asset-loading/SKILL.md).
- For a loading screen that freezes, a long first visit or a stop right after the start button, use [threejs-fast-loading](skills/threejs-fast-loading/SKILL.md). Run its checker on every game before release and measure a first visit with new shaders.
- For missed taps or repeated presses, use [threejs-input-handling](skills/threejs-input-handling/SKILL.md). If one contact deals damage repeatedly, use [threejs-physics-collisions](skills/threejs-physics-collisions/SKILL.md).
- When the cause is unclear, replay the same inputs with [threejs-debugging](skills/threejs-debugging/SKILL.md) and find the first incorrect tick or event.

## Maintaining this repository

Keep the skill self-contained. Use relative links inside it. Distinguish the example game's measured settings from project defaults. Test checker changes with both valid and incomplete assets. Keep private workspace instructions and third-party game assets out of this repository.
