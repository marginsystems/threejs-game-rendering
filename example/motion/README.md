# Stride

Run `npm ci` and `npm run demo` at the repository root. Open [Stride](http://127.0.0.1:41973/example/motion/). The study is silent and loads only local files.

1. Start **Auto loop** at 0.5× for a walk, jog, planted stop, interrupted punch and recovery. The bars show mixer contributions including the outgoing strike. Use 1–4 to take over or Space to pause with the scene focused.
2. Switch **Blending** off before changing gaits to compare instant switches with a smooth handover. Short strides still mix in idle to match travel speed.
3. Select **Foot view** at 0.25×. Green rings show toes near the floor, including when correction is disabled. Compare a stance against the half-metre grid with **Foot planting** off and on. Drag to orbit and scroll to zoom.
4. [Check the character and walk GLBs](https://marginsystems.github.io/threejs-game-rendering/example/glb-animation-checker/). The 65-joint model and its animation live in separate files. If your own character has no clips, check whether it also needs an animation file.
5. Use [the player guide](../../skills/threejs-character-animation/references/runtime.md) to wire another character. Match real clip speeds and contact phases. This example fits rest rotations and hip translation before playing each clip. It moves along +Z with a following studio and fixed world-space grid marks.

## Lighting

The [studio script](studio.py) bakes a 512² linear Cycles atlas and six diffuse hemispheres at each of 441 probes with 48 samples and four bounces. Run from the repository root in a disposable Blender 4.4 session.

```sh
blender -b --factory-startup -t 1 --python-exit-code 1 -P example/motion/studio.py
```

The studio follows the actor with live key and rim lights, a room environment, contact shadows and a 2048² shadow map. The softbox bake provides fill. The canvas renders at display density with native MSAA or double resolution if fewer than four samples are available.

## Asset credits

The GLBs are CC0 1.0 assets by Quaternius, prepared by [The Lost Storm contributors](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/ASSETS.md). They are copied unchanged from [public/models at 44ccbdc](https://github.com/marginsystems/the-lost-storm/tree/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/public/models).

- `characters/man.glb` uses [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html).
- `wear/man/ranger.glb` uses [Modular Character Outfits Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html). Only Ranger pieces are attached.
- `animations/universal/{Idle_Loop,Walk_Loop,Jog_Fwd_Loop,Punch_Cross}.glb` come from [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) and [Library 2](https://quaternius.com/packs/universalanimationlibrary2.html).
- [fit.js](fit.js) ports The Lost Storm’s src/render/clip-fit.ts under its [MIT license](LICENSE).
