import * as T from 'three';
import { presentation } from './pose.js';
import { createProceduralHuman } from './locomotion/src/index.ts';

import { resolveProfile } from './profiles.js';
import { dress } from './body.js';
export { profiles } from './profiles.js';

const dt = 1 / 120;
// All joint centres in metres. Forward is +Z, anatomical left is +X.
// The soles, ball pivots, and shell profiles share these dimensions.
export function createHuman(options = {}, { x = 0, z = 0 } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.max(Math.abs(x), Math.abs(z)) > 20000)
    throw new RangeError('Use a finite spawn inside the ground plane');
  const profile = resolveProfile(options);
  const fit = Object.freeze({
    thigh: 0.44 * profile.legs,
    calf: 0.435 * profile.legs,
    pelvis: 0.183 * profile.build,
    ankle: 0.085,
    ball: 0.022,
    offset: 0.149,
  });
  const root = new T.Group(),
    bones = {};
  root.name = profile.name;
  function joint(name, parent, x, y, z) {
    const o = new T.Bone();
    o.name = name;
    o.position.set(x, y, z);
    parent.add(o);
    bones[name] = o;
    return o;
  }
  const hips = joint('hips', root, 0, fit.thigh + fit.calf + fit.ankle, 0);
  const spine = joint('spine', hips, 0, 0.108, 0),
    chest = joint('chest', spine, 0, 0.182, 0);
  const neck = joint('neck', chest, 0, 0.237, 0.007);
  joint('head', neck, 0, 0.092, 0.021);
  const mapping = { hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head' };
  for (const [id, side, sign] of [
    ['L', 'left', 1],
    ['R', 'right', -1],
  ]) {
    const thigh = joint('thigh' + id, hips, (sign * fit.pelvis) / 2, 0, 0);
    const shin = joint('shin' + id, thigh, 0, -fit.thigh, 0);
    const foot = joint('foot' + id, shin, 0, -fit.calf, 0);
    joint('toe' + id, foot, 0, fit.ball - fit.ankle, fit.offset);
    const collar = joint('collar' + id, chest, sign * 0.03 * profile.build, 0.162, -0.008);
    const upper = joint('upper' + id, collar, sign * 0.173 * profile.build, 0.006, 0);
    // A small anatomical A pose gives the controller an unambiguous
    // outboard direction on each side, even as the collarbones rotate.
    upper.rotation.z = sign * 0.36;
    const lower = joint('lower' + id, upper, 0, -0.303, 0);
    joint('hand' + id, lower, 0, -0.257, 0);
    mapping[side] = { thigh: thigh.name, shin: shin.name, foot: foot.name, toe: 'toe' + id };
    mapping[side + 'Arm'] = {
      shoulder: collar.name,
      upperArm: upper.name,
      forearm: lower.name,
      hand: 'hand' + id,
    };
  }
  // A private, unrendered contact plane for the planner's world-space queries.
  const plane = new T.Mesh(new T.PlaneGeometry(50000, 50000));
  plane.rotation.x = -Math.PI / 2;
  plane.updateMatrixWorld();
  const human = createProceduralHuman({
    model: root,
    mapping,
    ground: [plane],
    seed: profile.seed,
    forward: new T.Vector3(0, 0, 1),
    config: {
      armAbduction: 6.2,
      idleArmAbduction: 5.65,
      runArmAbduction: 9,
      runArmInward: 17,
      runHeelLiftAngle: 53,
      runCrouch: 0.105,
      jogDutyFactor: 0.33,
    },
  });
  const visible = presentation(root, human, fit);
  if (human.warnings.length) console.warn(human.warnings);
  let requested = 'stop',
    turning = false,
    heading = 0,
    time = 0,
    remaining = 0,
    disposed = false;
  function activate() {
    human.targetSpeed = requested === 'stop' ? 0 : profile[requested];
    human.targetHeading = heading;
  }
  function drive(action, direction) {
    if (disposed) throw Error('Disposed actor');
    if (!['stop', 'walk', 'run', 'turn'].includes(action)) throw new Error('Unknown action ' + action);
    if (direction !== undefined && !Number.isFinite(direction))
      throw new RangeError('Expected heading in radians');
    if (action === 'stop') {
      heading = human.heading;
      requested = 'stop';
      turning = false;
      human.stop();
      human.targetHeading = heading;
      return;
    }
    if (action === 'turn') {
      if (turning) return;
      if (requested === 'stop') requested = 'walk';
      heading = direction ?? human.heading + Math.PI;
      const target = human.position
        .clone()
        .add(new T.Vector3(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(14));
      human.moveTo(target, { avoid: false });
      turning = true;
    } else {
      requested = action;
      // Setting either target cancels the planner. A pace change on its own
      // should take effect as the runner comes out of the turn.
      if (turning && direction === undefined) return;
      turning = false;
      if (direction !== undefined) heading = direction;
      activate();
    }
  }
  function tick() {
    time += dt;
    human.update(dt);
    if (turning && Math.cos(human.heading - heading) > 0.995 && human.speed > 0.63) {
      turning = false;
      activate();
    }
    root.updateMatrixWorld(true);
    visible.update();
  }
  function advance(seconds) {
    if (disposed) throw Error('Disposed actor');
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Expected nonnegative seconds');
    remaining += Math.min(0.1, seconds);
    while (remaining + 1e-12 >= dt) {
      tick();
      remaining -= dt;
    }
    actor.updateForm();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    human.dispose();
    visible.root.removeFromParent();
    for (const item of resources) item.dispose();
  }
  const actor = {
    profile,
    fit,
    root: visible.root,
    bones: visible.bones,
    drive,
    advance,
    dispose,
    get time() {
      return time;
    },
    get speed() {
      return visible.speed;
    },
    get heading() {
      return visible.heading;
    },
    get travel() {
      return visible.travel;
    },
    get turning() {
      return turning;
    },
    get mode() {
      return requested;
    },
    phase: visible.phase,
  };
  dress(actor);
  // Reset computes the first anchors. Pose the legs on them before
  // priming the history, or the first frame blends from the bind pose.
  human.shiftOrigin(new T.Vector3(x, 0, z));
  human.update(dt);
  root.updateMatrixWorld(true);
  visible.update();
  actor.updateForm();
  // Only dispose resources created here. A game may attach shared gear later.
  const resources = new Set([plane.geometry, plane.material]);
  visible.root.traverse((o) => {
    if (!o.isMesh) return;
    resources.add(o.geometry);
    for (const m of [].concat(o.material)) {
      resources.add(m);
      for (const texture of [m.map, m.normalMap, m.roughnessMap]) if (texture) resources.add(texture);
    }
  });
  return actor;
}
