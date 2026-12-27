import assert from "node:assert/strict";
import { test } from "node:test";
import { Bone, Group, Vector3 } from "three";
import { proceduralStride } from "threejs-skills/motion";

function rig(scale = 1) {
  const parent = new Group(), root = new Group();
  parent.add(root);
  if (scale !== 1) {
    parent.position.set(8, 0.35, -4);
    parent.rotation.y = -0.4;
    root.rotation.y = 1.2;
    root.scale.setScalar(scale);
  }
  const rest = [];
  function joint(parent, name, x, y) {
    const node = new Bone();
    node.name = name;
    node.position.set(x, y, 0);
    parent.add(node);
    rest.push([node, node.position.clone(), node.quaternion.clone()]);
    return node;
  }
  const pelvis = joint(root, "pelvis", 0, 1);
  const feet = ["l", "r"].map((side, i) => {
    const thigh = joint(pelvis, "thigh_" + side, i ? -0.1 : 0.1, 0);
    const calf = joint(thigh, "calf_" + side, 0, -0.45);
    return joint(calf, "foot_" + side, 0, -0.45);
  });
  const driver = proceduralStride(root, { upperBody: false });
  function frame(dt, speed = 0) {
    root.translateZ(dt * speed);
    const { planted } = driver.update(dt);
    return feet.map((foot, i) => ({
      planted: planted[i],
      // Sample the actual heel and forefoot, independent of the IK targets.
      sole: [-0.05, 0.12].map(z => foot.localToWorld(new Vector3(0, -0.1, z))),
    }));
  }
  return { driver, frame, root, rest, floor: parent.position.y, scale };
}

function checkPlant(sole, anchor, { floor, scale }, tolerance) {
  sole.forEach((point, i) => {
    const slip = Math.hypot(point.x - anchor[i].x, point.z - anchor[i].z);
    assert.ok(slip <= tolerance * scale, `sole slipped ${slip} m`);
    assert.ok(
      Math.abs(point.y - floor) <= 0.012 * scale,
      `loaded sole height ${point.y - floor} m`,
    );
  });
}

function travel(actor, speed, dt) {
  const { frame, floor, scale } = actor;
  const anchors = [null, null], clearance = [0, 0], contacts = [];
  for (let t = 0; t < 4; t += dt) {
    const feet = frame(dt, speed);
    if (t < 0.6) continue;
    feet.forEach(({ planted, sole }, i) => {
      if (!planted) {
        anchors[i] = null;
        const height = Math.min(...sole.map(p => p.y)) - floor;
        clearance[i] = Math.max(clearance[i], height);
        return;
      }
      const anchor = (anchors[i] ??= { sole, start: t });
      checkPlant(sole, anchor.sole, actor, 0.01);
      // Count each sustained support window once.
      if (!anchor.counted && t - anchor.start >= 0.06) {
        contacts.push(i);
        anchor.counted = true;
      }
    });
  }
  assert.ok(contacts.length >= 4, `too few landings at ${speed} m/s`);
  for (let i = 1; i < contacts.length; i++)
    assert.notEqual(contacts[i], contacts[i - 1], "landings must alternate");
  for (const height of clearance)
    assert.ok(height > 0.025 * scale, `swing cleared only ${height} m`);
}

function stop(actor, dt) {
  for (let i = 1; i < Math.floor(0.85 / dt); i++) actor.frame(dt);
  const anchors = actor.frame(dt);
  for (let t = 0; t < 0.5; t += dt)
    actor.frame(dt).forEach(({ sole }, i) =>
      checkPlant(sole, anchors[i].sole, actor, 0.003));
}

for (const [hz, scale] of [[30, 1], [60, 1], [120, 1], [60, 1.25]]) {
  test(`plant, swing and stop at ${hz} Hz with scale ${scale}`, () => {
    const actor = rig(scale), dt = 1 / hz;
    actor.frame(dt);
    for (const speed of [1.55, 3.7]) {
      travel(actor, speed, dt);
      stop(actor, dt);
    }
    actor.driver.dispose();
  });
}

test("reset after teleport and restore the standing rig on disposal mid-run", () => {
  const actor = rig(), dt = 1 / 60;
  for (let i = 0; i < 45; i++) actor.frame(dt, 3.7);
  actor.root.position.set(-12, 0, 24);
  actor.driver.reset();
  for (const { sole } of actor.frame(dt))
    for (const point of sole)
      assert.ok(point.distanceTo(actor.root.position) < 0.6, "stale foot anchor");
  stop(actor, dt);
  for (let i = 0; i < 40; i++) actor.frame(dt, 3.7);
  actor.driver.dispose();
  for (const [node, position, rotation] of actor.rest) {
    assert.ok(node.position.distanceTo(position) < 1e-6, node.name);
    assert.ok(node.quaternion.angleTo(rotation) < 1e-6, node.name);
  }
});

test("steer, accelerate and brake on uneven steps without moving the support foot", () => {
  const actor = rig(), anchors = [null, null], contacts = [0, 0];
  let time = 0;
  for (let i = 0; time < 6; i++) {
    const dt = [1 / 120, 1 / 48, 1 / 30, 1 / 80][i % 4];
    const speed = Math.max(0, Math.min(time * 2.5, 3.7, (4 - time) * 3));
    if (time < 5) actor.root.rotation.y += dt * (time < 4 ? 0.55 : -1.4);
    const feet = actor.frame(dt, speed);
    feet.forEach(({ planted, sole }, side) => {
      if (!planted) {
        anchors[side] = null;
        return;
      }
      if (!anchors[side]) {
        anchors[side] = sole;
        contacts[side]++;
      }
      checkPlant(sole, anchors[side], actor, 0.001);
    });
    time += dt;
  }
  assert.ok(contacts.every(count => count >= 4));
  stop(actor, 1 / 60);
  actor.driver.dispose();
});

test("reject mismatched skeletons and invalid simulation steps", () => {
  const { root, driver } = rig();
  assert.throws(() => driver.update(0), RangeError);
  assert.throws(() => driver.update(NaN), RangeError);
  assert.throws(() => driver.update(0.3), RangeError);
  driver.dispose();
  assert.throws(() => proceduralStride(root), /joint/);
  assert.throws(() => proceduralStride(root, { soleHeight: -1 }), /height/);
  root.scale.y = 2;
  assert.throws(() => proceduralStride(root, { upperBody: false }), /scale/);
});
