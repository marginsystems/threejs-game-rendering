# Using the experimental runner

## Set up a project copy

Use a project with Three.js 0.180.0, ES modules and a TypeScript-aware bundler such as Vite or esbuild. The project needs one shared copy of Three.js. The checks use Node 22.20 or later with native TypeScript stripping.

From the game project, point `SKILL` at the experiment folder. Use an unused directory under the project source tree. Node cannot strip TypeScript inside `node_modules`.

```sh
node "$SKILL/scripts/prepare.mjs" src/people
node src/people/check.mjs
```

The preparation script uses Git to fetch only the pinned revision of [Pablo Mesquida’s three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion/tree/55513e46e0998af456953eefc95942ba53b1b90c) and selects its source and MIT notice. For offline use, pass an existing checkout containing that commit as the second argument. No dependency lifecycle scripts run. Retain the project, library and Three.js notices when distributing a build. A prepared actor needs no network requests, character files or animation clips at runtime.

## Build and direct a character

```js
import { createHuman, profiles } from './people/runner.js';

const runner = createHuman({
  ...profiles.sam,
  name: 'Rae',
  legs: 0.94,
  build: 0.93,
  jawWidth: 0.9,
  hairStyle: 'crop',
  hairColor: 0x39231f,
  jersey: 0x167960,
  walk: 1.24,
  run: 3.45,
  seed: 22,
}, { x: -2, z: 3 });
scene.add(runner.root);
const followTarget = runner.travel.clone();
runner.drive('walk');

// Call from the existing frame loop before the camera and renderer.
function updateActor(seconds) {
  runner.advance(seconds);
  followTarget.copy(runner.travel);
}
```

Call `drive('run')`, `drive('turn')` and `drive('stop')` on state changes. Default travel is along +Z. The optional second argument to walk or run is an absolute heading in radians towards +X. Use `drive('turn', heading)` for a deliberate turn to a heading. Turn alone reverses direction and starts walking from rest. A pace change during a turn queues the new pace. Stop interrupts the turn. Supply a heading with a new pace to take steering control immediately.

Use metres, +Y up, an identity parent and level ground at y = 0. Avoid translating or scaling the displayed skeleton externally. Pass a second argument with the initial x and z coordinates in metres (within ±20,000 m) when spawning a cast. The default is the origin. Read the displayed `bones`, `speed`, `heading` and `phase('left')` or `phase('right')` for effects. The plane extends to ±25,000 m in each horizontal axis. Keep movement inside its bounds. The camera should follow `travel` so ankle corrections do not move the shot. The planner reports `time`, `mode` and `turning` immediately. The displayed pose and its measurements trail it by seven ticks, about 58 ms. Simulation runs at 120 Hz and clamps a single frame to 100 ms. Reset the caller's clock after a hidden tab resumes. Call `dispose()` when removing a character.

## Change the design

| Property | Interpretation |
| --- | --- |
| `legs`, `build` | Leg length and body width factors from 0.88 to 1.12. The reference thigh and shin are 440 mm and 435 mm. Shoe length stays fixed. |
| `faceWidth`, `jawWidth`, `noseScale` | Width 0.90–1.10, jaw 0.83–1.17, nose 0.80–1.20. |
| `hairStyle`, `beard` | Use `wave`, `crop` or `bun` and a boolean for facial hair. |
| `skin`, `hairColor`, `jersey`, `trim` | Numeric sRGB colours from 0x000000 to 0xffffff. |
| `raceKit` | Toggle the numbered jersey and alternate stripe treatment. |
| `walk`, `run`, `seed` | Walking speed 0.8–1.65 m/s, running speed 2.8–4.2 m/s. Use a stable integer seed from 0 to 16777215. |

For a different silhouette, edit the cross sections in [body.js](../assets/body.js). Limb profiles use millimetres while joint positions use metres. Keep the first and last rings inside adjoining garments. The shoulder rest angles give each elbow a consistent outward direction. [head.js](../assets/head.js) shares one surface across features and eyelids. [shoe.js](../assets/shoe.js) saves both tread arrays before batching the meshes.

## Review the result

Run the prepared check after adding a profile to the presets. It samples both legs, shoe vertices and heel and ball markers. Check the planted-foot view and side silhouette at full speed and frame by frame. The largest second difference in knee angles tracks sudden changes between consecutive 60 Hz intervals. The drift statistic includes only continuous support windows of at least 50 ms with the marker within 3 mm of the ground. It can miss rotating or briefly lifted feet. Check the first step and cut a turn short in both directions before accepting the motion.

The actor is tuned for one or a few visible characters. The CPU deforms the limbs and clothing, and the renderer needs dynamic shadows, contact lighting and anti-aliasing. Check frame cost and visual fit before using it in a crowd.
