---
name: threejs-scene-reconstruction
description: Turn an existing reconstructed Blender scene, including NVIDIA SceneAnything files, into a walkable Three.js environment. Audit and export a static GLB, preserve semantic labels, match reference cameras, repair materials and lighting, and test collision geometry.
---

# Walk through a reconstructed Blender scene

Start from an editable mesh scene. If the only input is a video or photograph, first obtain a reconstruction or model the visible layout. This helper processes an existing `.blend`. Identify inferred surfaces and check what the player can see from behind them. Check separate rights for the source, generated scene, textures and public redistribution.

See [Neon Waterfront](references/neon-waterfront.md) for measured scene data and a worked example. Choose the camera, lighting and route for your own scene.

## Inspect before exporting

Use a disposable process with only the intended source files and their dependencies. The helper disables Blender script auto-execution. Opening a scene can still load linked resources. Keep the editable master unchanged.

From this skill directory, use [uv](https://docs.astral.sh/uv/) on a platform with the Blender 5.0.1 Python wheel for CPython 3.11. Give each run a new output directory outside the published game.

```sh
uv run scripts/prepare_scene.py street.blend work/inspection
uv run scripts/prepare_scene.py street.blend work/transfer --export
```

Read `report.json`. It records the input hash, saved frame, cameras, light types, material warnings and source mesh statistics. Check the triangle totals for repeated geometry. Source counts include hidden meshes and exclude modifier results. Material flags are clues from top-level nodes. Inspect groups and check which inputs actually reach the output.

The second command adds `scene.glb` and its measured inventory. It exports the active scene's renderable objects at the saved frame, applies mesh modifiers, and includes cameras and supported lights without animation. Inspect Geometry Nodes instances and deformed meshes separately. It keeps only the SceneAnything string and integer properties `sa_semantic_label`, `sa_semantic_name` and `sa_semantic_id` in extras. Inspect remaining names, metadata and textures before sharing. For other schemas adapt the allowlist and label checks. Treat this as an intermediate asset.

## Match the camera and labels

1. Check scale against a known dimension. A camera at identity looks straight down in Blender. If the active camera is absent or unsuitable, choose a new pose in the scene, then render a Cycles reference there. Record frame, aspect, field of view, exposure and color transform.
2. Blender world `(x, y, z)` maps to Three.js `(x, z, -y)`. The report already uses Y up. Load the GLB once with `GLTFLoader` and leave its converted axes intact. At the source aspect, use the reported vertical field of view for an unshifted perspective camera. Match lens shift separately for an asymmetric frustum. Check a near corner and a distant edge before adjusting light.
3. Compare the source and exported label counts. One glTF node with several materials can become a group of meshes in Three.js. Walk up from the raycast hit to find the nearest labeled owner. A category ID can repeat across hundreds of objects. Keep a separate identity for the object you want to move.

```ts
import type { Object3D } from 'three'

function labeledOwner(hit: Object3D): Object3D | undefined {
  for (let node: Object3D | null = hit; node; node = node.parent) {
    if (typeof node.userData.sa_semantic_label === 'string') return node
  }
  return undefined
}
```

Check the result with a flat color per category. Confirm selection still works after batching. Instance repeated static meshes by spatial cell and material, preserving an instance-to-owner lookup. Keep doors, movable props and switchable fixtures independent.

## Recover the appearance

Change one pass at a time. Compare the same view against Cycles after each step.

| Symptom | What to check |
| --- | --- |
| A solid box fills the sky | Hide the volume carrier in the main and reflected Three.js passes. Reproduce atmospheric falloff with fog. Keep boundary geometry that also has a visible surface. |
| Flat pavement or blank signs | Check the exported image count and UV coverage. Unwrap hero objects and bake procedural base color, tangent normals and roughness separately. Use metre-scaled world projection on continuous surfaces. |
| Blown highlights | Isolate emissive geometry, punctual lights and the environment. Compare one neutral surface under one fixture. Check light units, falloff, exposure and tone mapping before applying any global multiplier. |
| Objects look detached | Bake static diffuse lighting in Cycles, excluding movable objects. Capture six opposing diffuse hemispheres per probe throughout the route. Sample in world space for moving objects, including their reflections. Keep live shadows and specular response. Count each direct and indirect contribution once. |
| Dry reflections or ghost light | Mask puddles by wetness, clip the reflected scene to the plane and distort reflected highlights with surface normals. Drive direct light and its local bounce together when a fixture changes. |

Keep base color in sRGB and normal, roughness and light data linear. Inspect each hero GLB. Verify a base color map of at least 1024 × 1024 and check the dimensions of the tangent-space normal and roughness maps too. Target at least 1024 × 1024 for all three. Check surface detail and moving highlights at the actual camera distance. Align any visible 4K photographic sky with the HDR lighting and Cycles bake. Inspect silhouettes in motion with full-resolution main and reflected targets and 4× MSAA or equivalent.

The [rendering kit](https://github.com/marginsystems/threejs-game-rendering/blob/main/KIT.md) supplies a Cycles probe baker and shaders for Three.js r180. Set the probe grid from the reachable area. Its planar atlas suits a level deck. Use separate receivers or unwrapped lightmaps where surfaces overlap in height. Rebuild affected bakes after placing occluders or changing light sources.

## Make the route walkable

- Cast downward at several offsets across each route section against confirmed floor meshes in world space. Preserve missing hits as gaps. Interpolate only across continuous walkable surfaces. Set eye height to camera Y minus the floor height at spawn so the first step keeps the reference framing.
- For a diagonal railing, project its transformed vertices within the player's height range onto the street tangent and its horizontal perpendicular. Fit segments to the inner edge and circles to isolated posts. Allow for the capsule radius once. Check their footprints in an overhead view before batching the render meshes.
- Draw a route over verified floor surfaces. The report's `meshes[].bounds` gives minimum and maximum Y-up corners in scene units. Use these boxes and labels to find candidates. A box around an arch blocks the opening. Fit ramps, boundary segments and wall or prop colliders to the actual surfaces. Check that railings stop the player and hanging signs leave headroom.
- Place the capsule on a supported floor and resolve motion at a fixed step. Sweep through each displacement, slide the remaining motion along the contact plane and reject unsupported drops. Check the highest step, steepest slope and narrowest opening against the chosen capsule. Keep the eye inside cleared space.
- Test a slow walk, diagonal movement into a corner, a sprint at a thin rail, an abrupt turn and loss of focus while moving. Check reset, keyboard, mouse and touch where supported. Compare new views from both ends of the route for holes, seams and stray geometry.
- Report the measured scene and GLB counts, material changes, bakes, probe coverage, camera poses, frame times, collision results and remaining differences. Separate observations from proposed fixes.
