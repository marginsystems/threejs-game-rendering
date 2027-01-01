# Foliage shading in WebGLRenderer

Patch `MeshStandardMaterial` through `onBeforeCompile` so plants share the scene's lights, shadows, environment and fog. Throw when an insertion point is missing, give each variant its own `customProgramCacheKey`, and remember that `material.clone()` drops the hook. The code here was run on r180. Check other releases in a browser before relying on it.

## Using the helper

Copy [foliage.ts](../assets/foliage.ts) and its license into the game. It covers normals, light through leaves, reduced specular, cutout edges, root blending, distance fade and wind for an ordinary `Mesh` or `InstancedMesh`.

```ts
import { bendNormals, createFoliage, createWind, leafTexture, measureLeaves } from './foliage.ts'

const wind = createWind(1, 0.6)
bendNormals(crownGeometry, 0.8)
const leaves = createFoliage({
  map: leafTexture(rgba, width, height),
  gain: measureLeaves(rgba).gain,
  wind,
  height: 12,
  toSun: directionToSun,
})
const crowns = new InstancedMesh(crownGeometry, leaves.material, count)
crowns.customDepthMaterial = leaves.depth
crowns.castShadow = crowns.receiveShadow = true

wind.update(deltaSeconds, camera.position)
```

- Geometry has its base at the origin and Y up. `height` is the plant height in local units.
- `rgba` holds sRGB bytes with straight alpha. The texture uses glTF orientation, with the first row at v = 0.
- For grass use `bendNormals(geometry, 1, 0.8)`, `bend: 0.2`, `ground` set to the soil color and `fade: 60`. Grass should not cast shadows.
- `through` scales transmitted light and `thickness` is how far toward the sun its shadow lookup moves. Set `coverage: false` without MSAA.
- The helper ignores normal maps. The sections below explain what it does and what to add for a fuller renderer.

## Normals

Store outward normals in the mesh: `normalize(mix(faceNormal, out, 0.75))`, where `out` blends the direction from the crown center with the direction from a point just below the local tuft. In the fragment shader replace `#include <normal_fragment_begin>` so back faces keep that normal:

```glsl
float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
vec3 normal = normalize(vNormal);
vec3 nonPerturbedNormal = normal;
```

Apply the normal map as a small offset on top of it and fade it out by 70 m.

## Light through leaves

Append after `#include <lights_physical_pars_fragment>`. `l.color` already includes shadow. `leafAo`, `leafAlbedo`, `leafThrough` and `through` are globals you set earlier in the fragment shader.

```glsl
void RE_Direct_Leaf(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V,
                    const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight o) {
  IncidentLight k = l;
  k.color *= mix(1.0, leafAo, 0.6);
  RE_Direct_Physical(k, P, N, V, CN, m, o);
  float nl = dot(N, l.direction);
  float wrap = max(saturate((nl + 0.2) / 1.2) - saturate(nl), 0.0);
  o.directDiffuse += k.color * wrap * RECIPROCAL_PI * leafAlbedo;
  float back = saturate((-nl + 0.5) / 2.25);
  float x = saturate(-dot(V, l.direction));
  float d = x * (0.5 - 1.0) * x + 1.0;
  float scatter = 0.5 * RECIPROCAL_PI / (d * d);
  o.directDiffuse += through * (back * scatter + 0.1 * RECIPROCAL_PI * saturate(0.5 - nl * 0.5)) * leafThrough * leafAo;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
```

`leafThrough = albedo * vec3(1.2, 1.4, 0.3) * 1.1`, zero on twigs. Halve it for conifers. After `#include <lights_physical_fragment>` scale `material.specularColor` and `material.specularF90` (and `specularColorBlended` where it exists) by 0.1 to 0.3.

One large shadow offset flattens a crown. Use two lookups instead. Offset the direct one about 0.25 m toward the sun, varied per card. For `through`, the light reaching the back of the leaf, patch the `getShadow` call for directional lights in `lights_fragment_begin` and sample a second time about 1.5 m further toward the sun:

```glsl
float near = getShadow(ARGS, vDirectionalShadowCoord[i]);
through = directLight.color * max(near, 0.7 * getShadow(ARGS, vDirectionalShadowCoord[i] + vec4(deep, 0.0)));
directLight.color *= near;
```

`ARGS` stands for the first five arguments of the original call. `deep` is `(directionalShadowMatrix[0] * vec4(toSun * 1.5, 0.0)).xyz`, computed per vertex. Fall back to `l.color` when the call is not found. Letting shadow casters pass a little more light than the visible leaves gives dappled ground.

On bark, add moss where a world-space noise, an upward normal and closeness to the ground agree.

## Sky light under canopy

Use baked probes where the scene has them, with crown proxies in the bake. Otherwise scale indirect light by `mix(1.0, 0.6, canopy)` from the canopy map blurred over about 10 m, fading the effect out toward treetops.

## Edges and mips

```glsl
a = clamp((a - 0.5) / max(fwidth(a), 1e-4) + 0.5, 0.0, 1.0);
```

Enable `alphaToCoverage` and 4x MSAA on the target that actually receives the scene. Bake coverage preservation into the mip chain of a KTX2 file, or build it at load with `leafTexture`. With ordinary images, scale alpha per mip by a precomputed factor or by `1.0 + 0.25 * mip`, and load them with `premultiplyAlpha: 'none'`. A 2D canvas erases dilated color. Fade cards seen edge-on below about 15 degrees.

## Grounding

```glsl
float root = (1.0 - smoothstep(0.0, 0.35, height01)) * 0.7;
root = max(root, smoothstep(15.0, 60.0, dist) * 0.8);
albedo = mix(albedo, groundColor, root);
```

Fit bases to slopes in the vertex shader with `y += dot(offset.xz, groundGradient) * (1.0 - smoothstep(0.0, ramp, localY))`, where `groundGradient` is the rise of the ground per metre along x and z.

## Wind

One uniform direction and strength. Sample gusts from value noise at 28 m and 9 m scrolling downwind. Trunk sway is about 1 percent of height at 0.2 Hz, branches add a faster bob, leaves flutter 1 to 3 cm. Grass bends about 20 percent of its height. Fade wind out between 50 and 90 m and use the same code in `customDepthMaterial`.

## Impostors

Bake 8 views around the plant with unlit color, view-space normal, occlusion and translucency. Draw one camera-facing quad and blend the two nearest views, weighting color by alpha. Dithering between them shows as a pattern. Trees beyond the shadow map and all impostors receive no self-shadowing, so darken the side facing away from the sun and the lower crown where the canopy is dense. Compare brightness with the last mesh level at the switch distance.
