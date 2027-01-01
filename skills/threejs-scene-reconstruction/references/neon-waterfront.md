# Neon Waterfront

This example starts with the editable Blender file from the generated video section of [NVIDIA Research’s SceneAnything gallery](https://research.nvidia.com/labs/rtr/project/sceneanything/all_results/#:~:text=Neon%20waterfront). The gallery separates the video, reconstruction and new camera views. Use the [Blender file](https://research.nvidia.com/labs/rtr/project/sceneanything/blend/09_neon_waterfront.blend) only under appropriate terms. The scene and its derivatives are outside this repository. No permission to redistribute the sample was evident on the gallery page.

The source SHA-256 was `d20598c96f5360f38d1eace2e6c9d3c9c918950052122ea2a58e128cea14dfae`. The following values describe one revision. Remeasure a different file.

## Establish a baseline

From the skill directory, with a separately obtained local copy, run the inspection and intermediate export.

```sh
uv run scripts/prepare_scene.py 09_neon_waterfront.blend work/waterfront --export
```

| Measurement | Result |
| --- | ---: |
| Mesh objects | 657 |
| Source triangles | 993,706 |
| Meshes without UV layers | 648 |
| Materials | 207 |
| Exported images before repair | 0 |
| Punctual lights | 21 point, 9 spot |
| Labeled mesh owners | 657 |
| Three.js r180 meshes after material splits | 3,020 |
| Intermediate GLB | 52,233,676 bytes |

The 192 objects labeled as lamps include strings and fixtures. Selecting those objects alone does not switch off all the emitted light. Track the actual lights, emissive materials, reflections and baked contributions too.

## Match two views

The stored camera sits at the origin looking straight down. Its first render was black. For the reference, keep the source world and choose two camera poses. Use the Standard view transform, exposure 0, 1280 × 720, Cycles with denoising and 20 samples. These coordinates are in Three.js metres.

| View | Eye | Target |
| --- | --- | --- |
| Tramway | (13, 1.75, 4.3) | (0, 2.7, −2) |
| Storefront | (0, 1.85, −3) | (6, 2.85, −6) |

Recreate the tramway camera in a Blender working copy.

```py
from mathutils import Vector

camera = scene.camera
camera.location = (13, -4.3, 1.75)
direction = Vector((0, 2, 2.7)) - camera.location
camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
camera.data.sensor_fit = "HORIZONTAL"
camera.data.angle = 1.4262501001358032
```

Blender’s camera angle here is the horizontal field of view in radians. Three.js takes a vertical field of view in degrees. Compute it at the reference render’s 1280 × 720 aspect ratio to keep the horizontal framing.

```ts
const aspect = 1280 / 720
const vertical = 2 * Math.atan(Math.tan(1.4262501001358032 / 2) / aspect)
const camera = new THREE.PerspectiveCamera(vertical * 180 / Math.PI, aspect, 0.055, 760)
camera.position.set(13, 1.75, 4.3)
camera.lookAt(0, 2.7, -2)
```

Check the nearest lamp, the pole beside the rails and the corner of the awning before adjusting materials.

## Restore the surfaces and illumination

1. Omit the solid `fog_volume` carrier in the browser. Recreate distance attenuation with a cool haze. The unmodified GLB placed the viewer inside an opaque box. The original spotlights also overexposed the shopfronts in a direct import.
2. Separate reusable surface UVs and unique illumination UVs. The deck uses metre-scaled texture projection. The storefront bake used a second UV set on selected faces. The prototype used 4K color, normal and packed roughness maps from [Wood Table 001](https://polyhaven.com/a/wood_table_001) and [Rough Plaster 03](https://polyhaven.com/a/rough_plaster_03). Compare the mean linear texture color with the original material. The wood was dark red and strongly tinted neutral boards when simply multiplied by their albedo.
3. Match the overcast horizon. The browser and bake used a 4096 × 2048 [Kloofendal Overcast panorama](https://polyhaven.com/a/kloofendal_overcast_puresky) graded in linear RGB by (0.55, 0.91, 1.07), zero rotation and intensity 0.20. These are artistic adjustments relative to the original Blender world.
4. Bake direct and indirect diffuse lighting without albedo on white receivers. For the deck, cast down to actual boards and track surfaces, then move the receiver just above them. Hide it from shadow and secondary rays. The 2112 × 640 deck atlas used 48 samples and four bounces. The 2048² façade atlas used 24 samples and five bounces, with padded charts for 18,033 faces. Uncharted faces need a fallback.
5. Shear the grid coordinates to follow the street. Keep the irradiance directions in world axes. For this deck, sample the linear texture with `flipY` on. Its square-root encoding decodes as follows.

```glsl
vec3 p = vec3(world.x, world.y, world.z - 0.42 * world.x);
vec2 uv = (p.xz + vec2(24., 12.)) / vec2(66., 20.);
vec3 encoded = texture(deckLight, uv).rgb;
vec3 lighting = 7.0 * encoded * encoded;
```

6. The volume contained 67 × 6 × 21 probes, origin (−24, 0.30, −12), spacing (1, 0.5, 1) in the sheared grid. Cycles sampled all six diffuse hemispheres per probe. Two RGBA half-float volumes occupy 135,072 bytes with X changing fastest. Sample the direction, strength, tint and ambient light per world point in the main and reflected views. Use one scale and decoding convention on both sides of the export.
7. Keep the deck and bay on separate reflection planes. The bay is at Y = −4. The deck slopes, so a single plane near the player's floor height is an approximation. Clip below each plane, hide its receivers and keep their texture out of that pass. Use the reflected view-projection matrix for lookup. Use wetness, Fresnel and overlapping step disturbances to vary the deck reflection.

## Fit a collision corridor

Use street distance `u` and cross-street distance `v`. Project the railing, post centres and shop steps into the same frame. A world-aligned box over the diagonal fence would block much of the street.

```ts
const c = 1 / Math.hypot(1, 0.41)
const u = (x + 0.41 * z) * c
const v = (z - 0.41 * x) * c
```

The route ran from −18 to 34 along the track. Repeated cross-sections at five offsets gave floor heights from −0.28 to +0.13 m. Interpolate those heights and add the camera's initial height above the floor. Use continuous segments for the shop boundary and rail, circles for posts, and a horizontal player radius of 0.34 m. A 60 Hz step at the maximum 4.65 m/s moves less than 8 cm. The prototype tested 120 sprint directions, diagonal sliding, corners, reset and varying display rates.

Compare the street and shop views again after batching. Keep a per-batch table mapping triangle intervals back to the owning object. Inspect a slow turn along the overhead wires, the reflection of a moving light and the edges of the route. The live renderer approximates the volumetric haze, glazing and glossy bounce. Check those areas explicitly before promising a match.
