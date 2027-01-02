---
name: threejs-fast-loading
description: Build loading screens for Three.js games that keep moving while the game loads, and make the first visit short. Use when writing a loading or boot screen, when a progress bar freezes, jumps or sits at 99%, when the page stands still right after the start button appears, when the first seconds of play stutter, or when a game downloads too much. Includes a static checker for oversized pictures and blocking code, a tool that measures a first visit, and tested TypeScript helpers.
---

# Loading screens that never freeze

A loading screen freezes for two separate reasons. Know which one you have before changing anything.

| Who is busy | What stops | What helps |
| --- | --- | --- |
| The page (JavaScript) | Everything a script moves, and every click | Let the browser run the animation. Cut the work or move it to a worker |
| The graphics process (shaders, first draws) | Everything on the screen, CSS animations too | Ask for shaders early, never draw with one that is not built, keep the canvas out of the picture |

The numbers here come from Three.js r180 shooters measured in Chrome on an Apple M2 with 8 GB. Treat them as a guide to what matters and measure your own game.

## 1. Look for the known mistakes

```sh
node <this skill>/scripts/check-loading.ts .
```

Run it in the folder of your game. Needs Node 22.20 or newer and nothing else. It reads the assets, the models and the source without starting the game, and says first which commit it read. Take that line seriously: an old copy reports problems that were fixed long ago. It finds pictures over 2048 pixels, the same picture inside several models, PNG photos, packed and unpacked geometry, downloads that wait for each other, shaders nobody waits for, decoded pictures that stay in memory and loading bars that need the page. `--strict` exits with an error for CI, `--json` prints data. Put budgets and accepted findings into `loading-check.json`:

```json
{ "budget": { "totalMB": 60, "cardMB": 1024 }, "allow": { "large-picture": ["public/sky.webp"] } }
```

A problem is almost always worth fixing. A look is a question: read the line before you change it. The checker reads the project as one text, so a single call to `compile` counts for every renderer in it.

## 2. Measure a first visit

Your own browser has the files and the shaders already, so you never see what a new player sees.

```sh
npm install --no-save playwright-core
node <this skill>/scripts/measure-loading.ts http://localhost:4173 --ready "document.body.dataset.screen === 'title'" --mbit 50
```

Run both lines in the folder of your game. It uses the Chrome you have installed. It makes every shader new to the driver, limits the line, and reports when the player can start, what was downloaded before that, and each time the picture stood still with who was busy. Serve the production build with the same compression as your host. Run before and after by turns, two times each. Read [measuring](references/measuring.md) before you trust a number.

## 3. Build the loading screen

1. **Put it into the HTML.** It has to show before the script arrives. Inline its style and keep it under a few kilobytes.
2. **Animate only `transform` and `opacity`, and hand the whole movement over at once.** `loadingBar` in [steady.ts](assets/steady.ts) gives the browser one long animation per step that keeps creeping towards the next one. With the page blocked for 5 s, a bar moved by `style.width` stood still for 5.2 s and this one for 0.3 s.
3. **Paint every word once, at the start.** The browser paints changed text and 2D canvases on the graphics card, where they wait behind your shaders. A tip that changed at the wrong moment stopped one loading screen for 1.5 s. Put all tips and status lines on the page from the beginning and switch them with `paintedWords` in [steady.ts](assets/steady.ts), which only fades. Give it every text it may show. One that is not in the list, such as an error, still works and is painted when it appears. Give canvases that are painted once and then used as a texture `willReadFrequently: true`, which keeps them on the processor. In one game both together took the stops while loading from 5.0 to 3.3 s.
4. **Hide the canvas until its first full picture is done.** A visible canvas is part of every picture the browser shows, so the loading screen waits for it even when it lies on top. Use `visibility: hidden`.
5. **Reveal after the card is done, not after `render` returns.** `render` only queues work. Wait for `cardDone`, then show the canvas, then the button. Skipping this gives the classic finish: the button appears and nothing moves for a second.

```ts
renderer.compile(scene, camera)
await sendPictures(renderer, textures, { sent: (share) => bar.to(0.7 + share * 0.2) })
await shadersReady(renderer)
await drawInGroups(renderer, scene, () => renderer.render(scene, camera))
renderer.render(scene, camera)
await cardDone(renderer)
canvas.style.visibility = ''
```

`drawInGroups` sends the scene a few objects at a time, so that the last `render` has nothing left to prepare. All three waits answer `false` when a browser cannot say, or when it takes too long: a minute for the shaders, 8 seconds for the other two. Go on all the same: a player with an old browser then sees a short stop instead of a loading screen that never ends.

## 4. Keep the graphics process free

- **Ask for shaders as soon as an object exists**, while other files are still on their way. Bind the real render target first and add the final number of lights, both are part of the shader.
- **Never draw with a shader that is not built.** The draw waits for it and for every one asked for before it. The usual culprits are small pictures drawn once while loading: an environment map, an icon, a texture atlas. One such badge cost 1.7 s in one piece.
- **Do not ask for the first full picture in one piece.** `drawInGroups` draws a dozen objects at a time, always with the next group queued. That halved the longest stop without a longer wait.
- **Expect a second cost at the first draw.** The driver prepares each shader again for every kind of target: format, samples, depth, blending. Draw everything once behind the cover, into targets of the same kind as in play.

[Shaders](references/shaders.md) explains each point with the code and lists what did not help.

## 5. Send less before the first screen

In this order, because each step is cheaper than the next:

1. Halve pictures nobody sees up close, and share the ones several models carry.
2. Start with half-size copies and swap in the full ones behind the title. In one game that took the files before the button from 73 to 41 MB without a visible change.
3. Load what the title does not show after the title.
4. Ask for everything at once. Let files that others depend on go first.

[Pictures and models](references/pictures.md) covers the swap, memory and formats.

## Common mistakes

- A bar that counts files. Ten small files finish at once and one large one holds it at 90%. Weigh steps by the time they take on a slow line.
- A bar at 100% while shaders still build. Keep the last tenth for them.
- Blaming the upload. A long `texImage2D` in a profile is usually the page waiting for a graphics process that builds shaders. A 2048 pixel picture took 5 ms on an idle card.
- Trading a freeze for a longer wait without saying so. Report both times: when the button comes and when the picture runs without a stop.
- A percentage in numbers, or a list of file names, next to the bar. Each change is painted anew.
- Measuring in the test browser of an automation tool. It freezes far less than the Chrome players have.
- `visible = false` on a light. The number of lights changes and every lit shader is built again. Set its intensity to 0.

## Check

Run `measure-loading.ts` on the production build with new shaders. After the button the picture should never stand still for more than 100 ms. While loading, every stop you can explain with your own code has to go. In a game with about 110 shaders, stops of up to half a second were left that come from the driver alone. Then press start the moment it appears, and once more on a slow line with `--mbit 10 --slower 4`. Report the time to the button, the megabytes before it, the longest stop, and the browsers and systems you did not measure.
