# Measuring a start

## Traps

- **Use the browser players have.** Playwright and Puppeteer bring their own test build of Chrome. With the same game and the same settings its loading picture stood still for 1.2 s, in the installed Chrome for 4.8 s. `measure-loading.ts` starts the installed one.
- **Your shaders are known.** The browser and the driver keep built shaders, on a Mac outside the browser profile, so a fresh profile is not enough. `measure-loading.ts` adds a line to each fragment shader that changes nothing but its text. Use `--known` for a later visit. Report the two separately.
- **The button is not the end.** The first frames after it often stand still for a second. Measure until the picture runs.
- **An idle page does not mean a free screen.** Count the pictures the browser shows, from a trace, and not `requestAnimationFrame` calls.
- **A profile shows who waits, not who works.** Long `texImage2D`, `bufferData`, `getProgramParameter` and `getActiveUniform` calls mostly wait for the graphics process. Repeat the call alone on an idle page before you optimize it.
- **Other programs count.** A photo library being indexed or a render in the background moved the time to the button by more than a second. Look at the load first, and alternate before and after: A, B, B, A.
- **Slowing the processor down in the browser** slows the page only. Shaders build as fast as before. A weak computer is slower at both.
- **`performance.getEntriesByType('resource')` keeps 250 entries** unless you raise `setResourceTimingBufferSize`, and files from another host have a size of 0 in it unless that host sends `Timing-Allow-Origin`. `measure-loading.ts` takes the sizes from the browser's network events.
- **A development server** sends hundreds of small files without compression. Measure the build.
- **Traces cost time.** Use them to find a stop. For the time to the button, prefer a run without one.

## What to write down

| | before | after |
| --- | --- | --- |
| Button, first visit, 50 Mbit/s | | |
| Picture runs without a stop from | | |
| Files before the button | | |
| Longest stop while loading | | |
| Longest stop in the 3 s after the button | | |
| Button, later visit | | |

Add the computer, the browser, and what you did not measure. Drivers build shaders in very different ways, so a result from a Mac says little about Windows. Test there before you promise anything for it.
