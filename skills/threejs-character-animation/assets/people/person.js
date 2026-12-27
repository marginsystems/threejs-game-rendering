import { createMover, createRig, Locomotion } from '../locomotion/index.js';
import { dress } from './body.js';
import { resolveProfile } from './profiles.js';
export { profiles } from './profiles.js';

// A complete character from code: skeleton, body, clothes and movement. Pass a
// profile, add `root` to the scene and call update() once per frame.
export function createPerson(options = {}, { x = 0, z = 0, yaw = 0 } = {}) {
  const profile = resolveProfile(options);
  const rig = createRig({ legs: profile.legs, build: profile.build, name: profile.name });
  const motion = new Locomotion(rig.body, { x, z, yaw, style: profile.gait });
  const mover = createMover({ x, z, yaw });
  const actor = {
    profile,
    root: rig.root,
    bones: rig.bones,
    body: rig.body,
    fit: { thigh: 0.44 * profile.legs, calf: 0.435 * profile.legs, ankle: 0.085, ball: 0.022, offset: 0.149 },
    motion,
    mover,
    time: 0,
    speed: 0,
    // Follow this point with the camera. It moves without the step's bounce.
    get travel() {
      return mover;
    },
    get heading() {
      return mover.yaw;
    },
    // `want` is { vx, vz, face } in metres per second and radians.
    update(dt, want) {
      mover.update(dt, want, motion.grip);
      actor.pose(dt, mover);
    },
    // Use this one when the game already moves the character.
    pose(dt, state) {
      rig.apply(motion.update(dt, state));
      rig.root.updateMatrixWorld(true);
      actor.time += dt;
      actor.speed = motion.speed;
      actor.updateForm();
    },
    dispose() {
      rig.root.removeFromParent();
      const owned = new Set();
      rig.root.traverse((o) => {
        if (!o.isMesh) return;
        owned.add(o.geometry);
        for (const m of [].concat(o.material)) {
          owned.add(m);
          for (const map of [m.map, m.normalMap, m.roughnessMap]) if (map) owned.add(map);
        }
      });
      for (const item of owned) item.dispose();
    },
  };
  dress(actor);
  rig.apply(motion.pose);
  rig.root.updateMatrixWorld(true);
  actor.updateForm();
  return actor;
}
