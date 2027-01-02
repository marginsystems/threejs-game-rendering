# Shaders while loading

## Three separate costs

1. **Text to program.** `renderer.compile` hands the text to the driver. Modern browsers build several at once, outside the page.
2. **Asking about a program.** Three.js reads the uniforms of a program at its first draw. If the program is not built, the page waits. The browser works through its queue in order, so it waits for everything asked for earlier as well.
3. **First draw.** On Metal and Direct3D the driver builds the final form of a shader when it first draws, once per combination of target format, number of samples, depth, blending and vertex layout. This happens in the graphics process, where it also stops CSS animations.

## Ask early, with the right state

`compile` bakes the current render target's format and the lights of the scene into the shader. Compile with the wrong ones and the first frame builds everything again.

```ts
const before = renderer.getRenderTarget()
renderer.setRenderTarget(stageTarget)
renderer.compile(part, camera, scene)
renderer.setRenderTarget(before)
```

If some lights arrive later, add stand-in lights with intensity 0 while compiling, so that the count is right from the start. The same goes for `castShadow`.

Call this each time a part of the game has arrived. The shaders then build while the rest is still downloading.

## Wait without blocking

`renderer.compileAsync` waits for the shaders of one scene. It looks at one program per material. A material used by both a skinned and a plain mesh has two, and the other is not waited for. `shadersReady` in [steady.ts](../assets/steady.ts) looks at all programs of the renderer, the oldest first, because asking about a later one is no use while the first is open.

Use it before **every** draw that happens while loading, not only the big one. Still Fall's kill badge is drawn once behind the loading screen. [`mintBadge`](https://github.com/marginsystems/stillfall/blob/729a16245d607e5c4f663422cbfbc323c0b4bae4/src/view/badge/index.ts#L102-L109) asks for its shaders, waits with [`builtSoFar`](https://github.com/marginsystems/stillfall/blob/729a16245d607e5c4f663422cbfbc323c0b4bae4/src/view/render/ready.ts#L21-L29) and only then draws. Before, it held the page and the loading picture for 1.7 s in one piece.

`PMREMGenerator` is such a draw too. Make one, call `compileEquirectangularShader()` early, use it for every environment map, and run it while files are still arriving.

Browsers without `KHR_parallel_shader_compile` cannot say whether a program is built. `shadersReady` returns `false` there at once. Carry on and accept the stop.

## The browser needs the card as well

Painting a page is work for the same graphics process. Changed text, a new border or a 2D canvas is painted there and waits for its turn and for a shader of its own. `transform` and `opacity` of a layer that is painted already need neither.

- Keep each word on a layer of its own with `will-change: opacity` and a start at `opacity: 0.002`. That is less than one step of 255, so nobody sees it, and the browser paints it at once. At 0 it may put that off until the word appears.
- In a trace such stops show as `DoEndRasterCHROMIUM`, with `RendererRasterWorker` for the page and `RendererMainThread` for 2D canvases.

## Draw everything once behind the cover

Nothing should draw for the first time in play. Make hidden effects visible for one frame, draw an explosion out of sight, show each weapon. Three things are easy to miss:

- Shadow and depth passes have shaders of their own.
- A small extra target of another kind repeats the third cost for everything in it. Drawing a town into a reflection cube without multisampling prepared all its 28 shaders a second time, 1.5 s on a first visit. Drawing it into a target like the main one and copying the result took that away.
- Objects outside the view are not drawn. Turn off `frustumCulled` for that frame.

## Ask for the first picture in groups

The first full picture sends all geometry and prepares most shaders for drawing. In one piece that was 3 s of work, and the browser could not show a single picture in between. `drawInGroups` in [steady.ts](../assets/steady.ts) shows 12 meshes at a time through their layers, renders, and goes on with the next 12 in a new task. A fence after each keeps it at most three groups ahead, so that the card never waits for the page. The longest stop went from about 1 s to 0.55 s, and the button came as soon as before. Waiting for each group to finish before asking for the next cost 1.2 s.

Pass it the function that draws a whole frame of your game, with shadows, reflections and post-processing. They have shaders of their own.

## What did not help

Measured by turns on a first visit, each in a game with about 110 programs:

- Drawing each thing as soon as its shader was ready, a few at a time, and sending geometry in portions. The loading screen did not get smoother and the button came 0.7 s later.
- Turning off `renderer.debug.checkShaderErrors`. It gained nothing overall. Keep it on in development.
- Cutting large pictures into strips. The wait moved into the first strip.
- Sending pictures only while no shader is being built. As many stops, and the button came 0.5 s later.

Fewer shaders is the only thing that shortens the work itself. Look for materials that differ in one define, and for the same material with and without a map, fog, or vertex colors.

## Flat varyings

`flat varying` takes its value from the last corner of a triangle in WebGL. Metal and Direct3D use the first, so the browser rewrites the index buffer of each draw on a Mac. If all three corners carry the same value, switch the rule and the cost is gone:

```ts
const rule = gl.getExtension('WEBGL_provoking_vertex')
rule?.provokingVertexWEBGL(rule.FIRST_VERTEX_CONVENTION_WEBGL)
```

That saved 300 MB of memory on a Mac. Windows was not measured.
