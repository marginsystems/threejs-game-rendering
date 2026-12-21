# Three.js browser game rendering

Use [threejs-game-rendering](skills/threejs-game-rendering/SKILL.md) for every Three.js game and rendering change. Read the relevant references before implementing. Preserve the art direction and verify quality from the actual gameplay camera.

- Check hero GLBs for base color (at least 1024 × 1024), normal and roughness maps. Target 1K or better for all three. Verify material response and asset licenses.
- Bake static diffuse lighting in Blender Cycles. Capture ±X, ±Y, ±Z lighting for moving objects, ship the volumes and sample them in world space. Rebuild affected data after scene or light changes.
- Match HDR lighting, live shadows and contact shadows. Keep the main and reflected views sharp through post-processing. Use 4× MSAA or equivalent. For water, verify moving reflections and interacting waves.
- Start playtests muted before launch. Check the build in motion at intended resolution and report evidence and gaps.

## Maintaining this repository

Keep the skill self-contained. Use relative links inside it. Distinguish the example game's measured settings from project defaults. Test checker changes with both valid and incomplete assets. Keep private workspace instructions and third-party game assets out of this repository.
