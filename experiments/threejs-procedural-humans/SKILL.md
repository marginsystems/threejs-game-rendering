---
name: threejs-procedural-humans
description: "Experimental, explicit opt-in only. Build distinct stylized human characters and generate walking, running, turns and stops from code in Three.js. Use when this experiment is requested. Existing skinned characters and clip retargeting belong to threejs-character-animation."
license: MIT
---

# Procedural humans

The [character animation skill](../../skills/threejs-character-animation/references/code-driven.md) now carries these bodies with its own motion generator and more directions. Use that one for new work.

Keep this experiment local to the requested scene. Leave existing actors, motion defaults and shared installs alone unless the user requests a change.

## Design the person first

Start from the silhouette at gameplay distance. Specify build, leg length, face, hair, clothing and gait before detailing the surface. For a cast, change the proportions and movement as well as the palette. Compare a front view, side stride and rear turn at the same scale.

[Profiles](assets/profiles.js) gives three starting points. For a shorter runner with a narrow jaw and a different cadence, spread `profiles.sam` and set the overrides in [the integration guide](references/integration.md). The torso, sleeves, hips, continuous legs, fixed-length bones and socks share the fit. Change the foot contact samples alongside any changes to the rubber tread. A painted sole or ankle marker alone can miss an edge going underground.

## Integrate the actor

1. Run [prepare.mjs](scripts/prepare.mjs) with a **new project folder** as its argument. It copies the generation code and fetches a pinned MIT locomotion library. Keep both licenses. The [guide](references/integration.md) covers offline setup, dependencies and runtime ownership.
2. Add the actor root to a level Y-up scene. Give the planner speed and heading commands. Call `advance(seconds)` once per frame. Follow the filtered travel position with the camera. The starter owns displacement, gait phase, skin deformation and shoe contact.
3. Review starts, turns at both speeds, interrupted turns and planted stops. Use [the motion checks](assets/check.mjs) on every new build. Inspect the actual character in motion as well as the numbers. Watch the trailing knee, toe roll, wrist clearance and shoulder seams from both sides.
4. Report which bodies and actions were checked, any clipping or slides, and the pose delay. This prototype covers athletic human builds on level ground. Treat slopes, arbitrary imported rigs, hand interactions and combat as separate work.
