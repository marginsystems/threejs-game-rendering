# CR-07 suspension lab

[Open the live study](https://marginsystems.github.io/threejs-game-rendering/example/suspension/) or run `npm ci` and `npm run demo` from the repository root and visit `http://127.0.0.1:41973/example/suspension/`. The example is silent.

1. Choose **Front**, then **Cycle travel**. Select marker 1 to locate the differential pivot. The wheel follows the swing axle’s arc.
2. Set **Wheel** to **Ghost**, enable **Link diagram** and select marker 2. Watch the lower eyes rotate under the upper mounts. The steel wire keeps its gauge while the spring pitch changes.
3. Choose **Overhead**, move the steering from lock to lock and try **Spin wheel**. The portal steers with the hub and stays independent of wheel spin. Reset restores the reference pose.

## Source and scope

This is a kinematic study of the +X, +Z corner of [Caldera Run at 6e82ba0](https://github.com/marginsystems/caldera-run/tree/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8). The rig shows joint motion without simulating the rover’s weight, tyres deforming under load or terrain forces.

- The six GLBs in assets are the unmodified [OpenCASCADE and Blender exports](https://github.com/marginsystems/caldera-run/tree/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8/public/models) for the wheel, portal, swing axle and three coilover parts. [cadManifest.json](assets/cadManifest.json) comes from src/vehicle. Code and assets are [MIT © 2026 Margin Systems](LICENSE).
- [rig.js](rig.js) adapts [crawlerView.ts](https://github.com/marginsystems/caldera-run/blob/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8/src/vehicle/crawlerView.ts) and the revolute joints in [rapierEngine.ts](https://github.com/marginsystems/caldera-run/blob/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8/src/sim/rapierEngine.ts). Coordinates in metres are relative to the differential pivot. The upper jig replaces the hull. As in the game, the radius rod is a visual link fitted between moving endpoints. The spring morph follows the eight CAD turns. The fixture, surface grain and inspection colours are specific to this study.
- The sweep uses the [CAD audit poses](https://github.com/marginsystems/caldera-run/blob/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8/cad/audit_cad_assembly.py) at −0.340, 0.036 and 0.135 radians. Steering follows the manifest’s ±0.44 radian range. Travel is vertical wheel-centre displacement relative to the audit rest pose.
- The gap projects the tyre and both springs onto the steered wheel axis. It subtracts the tread half-width rounded up to 638 mm and a conservative coil envelope from the separation. It covers only this pair. The [upstream CAD report](https://github.com/marginsystems/caldera-run/blob/6e82ba03073c5f1d405e7eac999adaa7f0d3bbd8/cad/cr07_cad_report.json) is a separate sampled check of the source vehicle. Run `npm test` to check the browser rig’s anchors and bound.
- The moving assembly is displayed at 0.32 scale inside [Stride’s empty Cycles studio](../motion/studio.py). The lights, floor atlas, directional probes and live shadow map stay separate from the mechanical measurements. The original baked occlusion is retained on the wheel, portal and beam. The renderer adds shared 1024² colour, normal and roughness detail maps.
