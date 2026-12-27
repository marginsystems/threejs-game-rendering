import { TwoBoneIK } from './locomotion/src/index.ts';
import { Quaternion, Vector3 } from 'three';

// Test both parts of the actual rubber sole against the studio floor.
// When the foot banks, its outside edge can be below both centre markers.
function treadHeight(bone, fallback) {
  const points = bone.userData.tread;
  if (!points) return fallback;
  const m = bone.matrixWorld.elements;
  let floor = Infinity;
  for (let i = 0; i < points.length; i += 3) {
    floor = Math.min(floor, m[1] * points[i] + m[5] * points[i + 1] + m[9] * points[i + 2] + m[13]);
  }
  return floor;
}

// The planner stays independent of the visible rig. This symmetric filter costs
// 58 ms of presentation latency at 120 Hz. Use one clock for all joints and
// the camera, and keep quaternions in the same hemisphere across a reversal.
export function presentation(model, human, fit) {
  const root = model.clone(true),
    bones = {},
    source = [model],
    dest = [root];
  model.traverse((o) => {
    if (o.isBone) {
      source.push(o);
      bones[o.name] = root.getObjectByName(o.name);
      dest.push(bones[o.name]);
    }
  });
  const radius = 7,
    sigma = 4;
  const travel = new Vector3(),
    heading = new Vector3(),
    firstDir = new Vector3();
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2),
  );
  const sum = weights.reduce((a, b) => a + b);
  for (let i = 0; i < weights.length; i++) weights[i] /= sum;
  const sole = [
    ['footL', -fit.ankle],
    ['toeL', -fit.ball],
    ['footR', -fit.ankle],
    ['toeR', -fit.ball],
  ];
  const adjusted = sole.map(() => new Vector3());
  const ik = new TwoBoneIK();
  const hingeAxis = new Vector3(-1, 0, 0),
    hip = new Vector3(),
    toward = new Vector3();
  const legs = ['L', 'R'].map((id) => ({
    rootBone: bones['thigh' + id],
    middleBone: bones['shin' + id],
    endBone: bones['foot' + id],
    target: new Vector3(),
    poleTarget: new Vector3(),
    hingeAxis,
    preserveEndRotation: true,
  }));
  const record = () => ({
    pos: source.map(() => new Vector3()),
    rot: source.map(() => new Quaternion()),
    contact: sole.map(() => new Vector3()),
    phase: ['', ''],
    speed: 0,
    heading: 0,
  });
  const list = weights.map(record),
    v = new Vector3(),
    bias = new Vector3(),
    delta = new Vector3();
  let first = true;
  function capture() {
    const sample = list.shift();
    list.push(sample);
    sample.speed = human.speed;
    sample.heading = human.heading;
    sample.phase[0] = human.footPhase('left');
    sample.phase[1] = human.footPhase('right');
    for (let i = 0; i < source.length; i++) {
      sample.pos[i].copy(source[i].position);
      sample.rot[i].copy(source[i].quaternion);
    }
    for (let j = 0; j < 4; j++) {
      const [name, h] = sole[j];
      sample.contact[j].set(0, h, 0).applyMatrix4(model.getObjectByName(name).matrixWorld);
    }
  }
  function update() {
    if (first) {
      for (let i = 0; i < weights.length - 1; i++) capture();
      first = false;
    }
    capture();
    const mid = list[radius];
    for (let b = 0; b < dest.length; b++) {
      const node = dest[b],
        origin = mid.rot[b];
      node.position.setScalar(0);
      let x = 0,
        y = 0,
        z = 0,
        w = 0;
      for (let i = 0; i < weights.length; i++) {
        node.position.addScaledVector(list[i].pos[b], weights[i]);
        const q = list[i].rot[b],
          s = q.dot(origin) < 0 ? -weights[i] : weights[i];
        x += s * q.x;
        y += s * q.y;
        z += s * q.z;
        w += s * q.w;
      }
      node.quaternion.set(x, y, z, w).normalize();
    }
    travel.copy(root.position);
    for (let j = 0; j < 4; j++) adjusted[j].copy(mid.contact[j]);
    // If a planted shoe is pivoting on the ball, let the heel come up. Measure
    // the yaw of the shoe itself so the free leg and camera have no influence.
    for (const [j, id] of [
      [0, 'L'],
      [2, 'R'],
    ]) {
      const axis = (dst, n) =>
        dst
          .subVectors(list[n].contact[j + 1], list[n].contact[j])
          .setY(0)
          .normalize();
      let pivot = 0;
      for (let n = 1; n < list.length; n++) {
        if (list[n].phase[j / 2] === 'SWING' || list[n - 1].phase[j / 2] === 'SWING') continue;
        const yawRate = axis(firstDir, n - 1).angleTo(axis(heading, n)) * 120;
        pivot += weights[n] * Math.min(1, yawRate / 2.1);
      }
      const lift = 0.175 * pivot;
      const ankle = bones['foot' + id],
        toe = bones['toe' + id];
      ankle.rotateX(lift);
      toe.rotateX(-lift);
      // Shift the support correction target, leaving the bone lengths intact.
      const h = adjusted[j],
        t = adjusted[j + 1];
      h.y += fit.offset * Math.sin(lift);
      h.lerp(t, 1 - Math.cos(lift));
    }
    root.updateMatrixWorld(true);
    // Restore a soft support constraint after averaging rotations. The pelvis
    // absorbs common error. Never force the knee back to full extension.
    bias.setScalar(0);
    let total = 0,
      minY = 10;
    for (let i = 0; i < 4; i++) {
      const [name, h] = sole[i],
        m = adjusted[i];
      v.set(0, h, 0).applyMatrix4(bones[name].matrixWorld);
      minY = Math.min(minY, v.y);
      const t = Math.max(0, Math.min(1, 1 - m.y / 0.031)),
        weight = t * t * (3 - 2 * t);
      delta.subVectors(m, v);
      bias.addScaledVector(delta, weight);
      total += weight;
    }
    bias.divideScalar(Math.max(1, total));
    if (minY < 0.014) bias.y = Math.max(bias.y, -minY);
    root.position.add(bias);
    root.updateMatrixWorld(true);
    // Both targets must be known before moving the hips. Keep a little
    // bend in the supporting leg even as the other leg passes through.
    let drop = Infinity,
      desired = 0,
      load = 0;
    for (const [i, id] of [
      [0, 'L'],
      [2, 'R'],
    ]) {
      const foot = bones['foot' + id],
        toe = bones['toe' + id];
      const vh = v.set(0, -fit.ankle, 0).applyMatrix4(foot.matrixWorld);
      const vt = delta.set(0, -fit.ball, 0).applyMatrix4(toe.matrixWorld);
      const h = adjusted[i],
        t = adjusted[i + 1],
        low = Math.min(h.y, t.y);
      const roll = Taper((h.y - t.y + 0.01) / 0.02);
      const height = Math.min(treadHeight(foot, vh.y), treadHeight(toe, vt.y));
      bias.subVectors(h, vh).lerp(vt.subVectors(t, vt), roll);
      bias.y = 0;
      bias.clampLength(0, 0.015).multiplyScalar(Taper(1 - low / 0.032));
      const stance = mid.phase[i / 2] !== 'SWING';
      const clearance = stance ? 0 : Math.max(0, low);
      const lift = (clearance - height) * Taper(1 - clearance / 0.032);
      bias.y = Math.max(-height, lift);
      const leg = legs[i / 2];
      const p = leg.target.setFromMatrixPosition(foot.matrixWorld).add(bias);
      hip.setFromMatrixPosition(leg.rootBone.matrixWorld);
      const reach = fit.thigh + fit.calf;
      const maxDistance = reach * 0.998;
      const flat2 = (p.x - hip.x) ** 2 + (p.z - hip.z) ** 2;
      const before = hip.distanceToSquared(v.setFromMatrixPosition(foot.matrixWorld));
      const desiredHeight = p.y + Math.sqrt(Math.max(0, before - flat2));
      const strength = Taper(1 - low / 0.055);
      desired += strength * (desiredHeight - hip.y);
      load += strength;
      const vertical = Math.sqrt(Math.max(0, maxDistance ** 2 - flat2));
      drop = Math.min(drop, p.y + vertical - hip.y);
    }
    // Prefer to keep the smoothed knee flexion. A soft upper bound
    // lets the pelvis react before a supporting leg reaches full length.
    const dy = desired / Math.max(1, load);
    const cushion = 0.028;
    const soft = Math.max(0, cushion - Math.abs(dy - drop));
    root.position.y += Math.min(dy, drop) - (soft * soft) / (4 * cushion);
    root.updateMatrixWorld(true);
    for (const leg of legs) {
      hip.setFromMatrixPosition(leg.rootBone.matrixWorld);
      toward.subVectors(leg.target, hip).normalize();
      leg.poleTarget
        .copy(hingeAxis)
        .transformDirection(leg.rootBone.matrixWorld)
        .cross(toward)
        .normalize()
        .add(hip);
      ik.solve(leg);
    }
    root.updateMatrixWorld(true);
  }
  function Taper(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  return {
    root,
    bones,
    travel,
    update,
    get speed() {
      return list[radius].speed;
    },
    get heading() {
      return list[radius].heading;
    },
    phase: (side) => list[radius].phase[side === 'left' ? 0 : 1],
  };
}
