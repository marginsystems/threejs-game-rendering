# Walk and run from code

[assets/locomotion](../assets/locomotion) moves a biped without clips, downloads or a mixer. One function call per frame turns position, velocity and facing into a pose. It covers standing, walking, running, strafing, backing up, turning on the spot, starting and stopping at any speed, on level ground. Keep clips for attacks, falls, climbing and acting.

Copy the folder and its license, or import `threejs-skills/locomotion`. It needs Three.js r180 and nothing else.

## A character that is code as well

[assets/people](../assets/people) adds a body, a head, clothes and shoes on the same skeleton. Nothing is loaded from disk.

```js
import { createPerson, profiles } from 'threejs-skills/people';

const ada = createPerson(profiles.ada, { x: 0, z: 0, yaw: 0 });
scene.add(ada.root);

function frame(dt, stick, aim) {
  // A velocity in metres per second. Leave `face` out to turn into the movement.
  ada.update(dt, { vx: stick.x * 3.6, vz: stick.y * 3.6, face: aim });
  camera.position.set(ada.travel.x, 2.2, ada.travel.z - 5);
}
```

Follow `travel` with the camera, never a bone. For a new person spread a profile and change the proportions as well as the colours. `legs` and `build` run from 0.88 to 1.12 and change the gait too. `gait` takes `bounce`, `arms`, `lean`, `width`, `hips`, `cadence` and `elbow` for personality.

## A character made for clips

`adopt()` measures the legs and feet of an existing model and drives its bones directly. The model keeps its mesh, skin weights and outfit.

```js
import { adopt, createMover, Locomotion, MIXAMO, QUATERNIUS } from 'threejs-skills/locomotion';

const rig = adopt(gltf.scene, QUATERNIUS); // or MIXAMO, or your own bone names
const motion = new Locomotion(rig.body);
const mover = createMover();

function frame(dt, want) {
  mover.update(dt, want);
  rig.apply(motion.update(dt, mover));
}
```

- Call it on the bind pose, standing on y = 0 and facing +Z. Keep the model at the origin. The motion moves the hips through the world itself.
- `Locomotion` works in the model's own units. For a model drawn at scale 1.2, put it in a parent with that scale and divide positions and velocities by 1.2.
- GLTFLoader removes the colon from `mixamorig:Hips`, and `MIXAMO` expects that spelling. A missing bone throws with its name.
- Look at the shoulders, the hands and the soles of every outfit from close by. A thick sole needs `floor`.

A game with its own movement code skips the mover and passes `{ x, z, yaw, vx, vz }`. The velocity has to match the change in position, otherwise the stride does not fit the ground. After a teleport create a new `Locomotion` at that place.

## A game that has to keep its mixer

`bakeStride(rig, { speed, heading })` writes one exact stride into an `AnimationClip` that starts at the left foot's touchdown. `clip.userData` holds the speed, stride length and contacts. Baked clips loop cleanly, but transitions are blends again. Prefer the live motion for the player.

## How it works

1. **One clock.** Cadence comes from the [gait table](gait.md) at the current speed. Both legs, the trunk and the arms read the same phase, so a change of speed never blends two unrelated poses.
2. **Planted foot, inverse kinematics.** The foot is locked to a point in the world. It rolls over heel, ball and toes and the knee bends to reach it. If the leg is too short, the pelvis gives way before it is stretched. The contact never moves.
3. **Foot in the air, forward kinematics from the hip.** The thigh swings through, the shin folds behind it, both reach for the landing. Every joint leaves with the angle, speed and acceleration it had on the ground and arrives with those the planted leg needs next. Backwards the hip leads as well, with the toes landing first.
4. **Trunk and head.** The pelvis turns with the leading leg, the chest against it. The neck takes out what is left, so the head stays on the target.
5. **Follow-through.** Chest, shoulder, elbow and wrist run 2.5, 4.5, 10 and 16% of a stride behind the pelvis.
6. **One foothold after the other.** The next spot is chosen at take-off from speed, acceleration and turning. It lies within reach and clear of the other foot, and it moves smoothly when the plan changes. The pelvis waits with a turn until the feet allow it. A leg that runs out of reach leaves early instead of stretching.
7. **Legs keep clear of each other.** They have a thickness, `girth`, and the one in the air opens at the hip to pass. In a hard change of direction both go wider.

Do not smooth the finished pose. A filter on the joints pulls planted feet along with the body, which is the sliding everybody notices.

## Check the motion

The checks follow from [what counts as natural](natural.md). The limits in the table are our own, set just above the hardest steady movement that looks right.

`inspector()` measures the finished bones, after your game has touched them. Feed it points of the visible sole, not a marker at the ankle.

```js
import { failures, inspector, TRANSITION } from 'threejs-skills/locomotion';

const look = inspector(rig.bones, { foot: solePoints, toe: toePoints });
// after every update, at 120 Hz:
look.sample(1 / 120, { L: !motion.legs[0].swinging, R: !motion.legs[1].swinging });
// at the end:
console.log(look.report, failures(look.report, TRANSITION));
```

| Check | Steady movement | Starts, stops, reversals |
| --- | --- | --- |
| `slide`, slip of a planted sole | 2 mm | 5 mm |
| `sink` below and `float` above the floor | 2 mm | 2 mm |
| `snap`, change of a joint's turning speed between two samples | 700 degrees/s | 1200 degrees/s |
| `range`, degrees outside the joint limits | 0 | 1 |
| `clash`, depth of one leg in the other | 0 | 0 |
| `jerk`, hardest change of a thigh's speed over 1/15 s | 200 rad/s² | 300 rad/s² |
| `headTilt` | 9 degrees | 9 degrees |

`seam(clip)` checks a baked loop for a gap in the pose and for a jerk across the ends. The joint names follow our own rig. For an adopted character check the ball of the foot and look at the picture, because its bones rest at other angles.

Pass `girth` to `inspector()` for a body with thicker legs. `balanceInspector()` adds weight and balance, from the bones and the points of the sole that touch the floor.

Run `npm ci && npm test` in the repository after every change. The tests cover eight directions, seven transitions, five bodies and four frame rates, compare the thigh and the weight with measured people, and break the pose on purpose to prove that each check notices. Then watch it at full speed and at a quarter of it, from the side and from the front. Numbers miss a movement that is smooth and wrong.

Known limits, from the same measurements:

- An instant reversal at full speed can still jump. Out of 64 of them 8 passed 1200 degrees/s. The worst we found is 2900, from backwards to forwards. The legs can touch for a moment, by up to 2 cm.
- Diagonally backwards at 1.2 to 2 m/s, where a walk becomes a run, the thigh is pushed up to 1.5 times harder than the limit for steady movement.
- The balance check still finds moments that no body could do: around push-off in a walk the ground would have to push up to 0.6 m outside the shoes, and the first steps into a run need a short pull from the floor.
- Backwards the body sits lower and takes shorter, quicker steps than people do.
- A foot in the air can skim the floor by a few centimetres in a walk, most in a sharp turn.
- Slopes, stairs, jumps, crouching and carrying are not covered.

One character costs about 0.1 ms for each 60 Hz frame on one processor core, before skinning. The bundled bodies deform their clothes on the CPU, so use them for a few characters and not for a crowd.
