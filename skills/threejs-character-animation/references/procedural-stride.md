# Walk and run from a standing rig

Use [proceduralStride](../assets/motion/procedural-stride.js) when a biped needs forward travel, gentle steering, steps in place while turning, and stops on level ground. It uses Three.js and a fitted skeleton. It does not load animation clips or contact a service. Check the rights for the model, clothing and any other performances separately.

## Set up the character

1. Put the character in a relaxed standing rest pose or a T-pose. Use a ground-level parent with +Y up and +Z forward. Keep the root upright, the two hips on opposite sides of its centre, and the skeleton uniformly scaled. Finish the outfit, facing and scale before calibration.
2. Measure ankle centre to outsole on the dressed model in world units. If both soles already sit at the root plane, the driver can infer the two heights from rest. Check that the soles are flat and the knees bend toward +Z. Give the hands a relaxed resting curl on the actual finger axes.
3. Make one driver per independent skeleton. Copy the [motion directory](../assets/motion) including its license or import from `threejs-skills/motion`. The default names match the Quaternius sample.

```js
import { proceduralStride } from "threejs-skills/motion";

// Construct at the spawn transform. Use metres and seconds.
const gait = proceduralStride(root);
function simulate(dt) {
  moveAndResolveCollisions(root, dt);
  const { speed, phase, planted } = gait.update(dt);
  // Apply torso and hand targets for any held prop now, then sample the mesh.
  traceFeet(speed, phase, planted[0], planted[1]);
}
```

The two game functions in this snippet stand for the controller and telemetry. Advance once per positive simulation step, ideally at 60 or 120 Hz. Subdivide long steps along the actual path. The driver rejects steps over 100 ms. Skip duplicate render samples and keep the camera on the same timeline as the pose. Continue updating during braking and rest. Call `gait.reset()` **after** a teleport, respawn or remount. Call `gait.dispose()` to restore the calibrated transforms before changing pose owner or rebuilding for a new scale.

The result object and its `planted` array are reused. Copy values for recordings. Speed is horizontal world distance per second. Phase runs from zero to one per cycle. The planted flags follow the two leg mappings in order and indicate intended support. Verify physical contact independently.

## Map another skeleton

```js
const gait = proceduralStride(root, {
  pelvis: "Hips", chest: "Spine2", head: "Head",
  legs: ["Left", "Right"].map(side => ({
    hip: side + "UpLeg", knee: side + "Leg", ankle: side + "Foot",
    shoulder: side + "Arm", elbow: side + "ForeArm", wrist: side + "Hand",
  })),
});
```

Match the names and hierarchy to the imported bones. Set `upperBody: false` to leave chest, head and arms under another pose owner. The driver still owns the pelvis and legs. Avoid a simultaneous full-body mixer. Use separate moves for climbs, jumps, backpedals, tight pivots under load and long strafes. This solver assumes a level, stationary floor. Do not feed it a teleport, moving platform or knockback as a run.

The driver divides measured speed by leg length. Both feet share a phase clock. A walk overlaps the two support windows. Running shortens support to allow flight. Each plant holds a world position and heading until lift. The next step predicts where the hips will be at mid-stance, limits changes of course and rolls the boot forward. The pelvis lowers to keep the ankle in reach, then a two-link solve places the knee and foot. The shoulders counter-rotate and the arms swing opposite the legs. At a stop the driver finishes the swing and gathers the trailing foot.

## Test the boots and the movement

Use a fixed side camera and the gameplay camera. Watch at normal speed, then step through toe-off, swing, heel strike and full support. Look for a locked knee, a double bounce, a flat shuffle, an arm entering the torso or fingers splayed during the run. Check both sides. Repeat starts, stops, blocked paths, steering and interruptions at several frame rates. Hold a prop only after checking the empty-handed motion.

Measure world points on the actual skinned heel, ball and toe after all corrections. Record each against the **first** point of its contact window. Report the maximum horizontal drift, minimum sole height, number and duration of contacts and swing clearance. Reject a test that finds no sustained contact on either side. A stationary ankle can hide a moving heel.

```js
// Use mesh-local vertex indices from this export and fresh vectors for a trace.
// Refresh the attached skin’s inverse bind transform before sampling offscreen.
root.updateMatrixWorld(true);
const points = indices.map(i =>
  boots.localToWorld(boots.getVertexPosition(i, new THREE.Vector3())));
```

For the Ranger study, three of five points within 15 mm of the floor mark a near-ground window. At 120 Hz the regression test requires at least two windows per side lasting ten intervals each, with less than 8 mm peak horizontal movement. Recalibrate these thresholds for other shoes, scales and toe rolls.

The Ranger sample needs a specific work-boot fit. One rear sole vertex has about 33% calf influence. The [Ranger fitting example](../assets/ranger-soles.js) returns a private geometry with the bottom 45 mm rigidly weighted to the matching foot. Assign it to the bound `Ranger_Feet` mesh before walking, pass `soleHeight: 0.09` on the metre-scale sample and dispose of the private copy when finished. Keep the cuff flexible. Verify the vertex selection and weights before adapting this to another mesh. Bare feet and flexible shoes need different toe mechanics.
