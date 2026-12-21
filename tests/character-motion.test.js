import { test } from "node:test";
import assert from "node:assert/strict";
import { AnimationClip, Group, NumberKeyframeTrack, Vector3 } from "three";
import {
  characterMotion,
  approachSpeed,
  travelStep,
  pivotCarry,
  strideContact,
} from "@marginsystems/threejs-game-rendering/motion";

const clip = (name, length, start, end = start) =>
  new AnimationClip(name, length, [
    new NumberKeyframeTrack(".position[y]", [0, length], [start, end]),
  ]);
const idle = clip("Idle", 1, 1),
  walk = clip("Walk", 2, 2),
  jog = clip("Jog", 1, 3),
  strike = clip("Strike", 0.5, 4, 6);
const gaits = [
  { clip: walk, groundSpeed: 1 },
  { clip: jog, groundSpeed: 5, jog: true },
];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);

test("start, transfer phase, keep jog while braking and plant into idle", () => {
  const root = new Group(),
    player = characterMotion(root, { idle, gaits });
  player.update(0.085, { speed: 1 });
  near(root.position.y, 1.5);
  player.update(0.415, { speed: 1 });
  near(player.current().time, 0.5);
  player.update(0, { speed: 5 });
  near(player.current().time, 0.25);
  player.update(0.2, { speed: 5 });
  player.update(0.03, { speed: 1, stoppingIn: 0.2 });
  const run = player.current();
  assert.equal(run.getClip(), jog);
  player.update(0.05);
  near(run.timeScale, 0.23);
  player.update(0.2);
  near(root.position.y, 1);
  assert.equal(run.isScheduled(), false);
  player.dispose();
  near(root.position.y, 0);
});
test("interrupt, restart and recover with a running stand layer", () => {
  const root = new Group(),
    player = characterMotion(root, { idle, gaits });
  player.update(0.07, { speed: 1 });
  const before = root.position.y;
  player.strike(strike);
  player.update(0);
  near(root.position.y, before);
  player.update(0.12);
  const contact = root.position.y;
  player.strike(strike);
  player.update(0);
  near(root.position.y, contact);
  player.update(0.02);
  const mid = root.position.y;
  player.update(0, { resume: true });
  near(root.position.y, mid);
  player.update(0.31);
  near(root.position.y, 1);
  player.strike(strike);
  player.update(0.62);
  near(root.position.y, 6);
  player.update(0.31, { resume: true, speed: 5 });
  near(root.position.y, 3);
  player.dispose();
});
test("custom chain swings the thigh, releases on lift and restores on disposal", () => {
  const [root, thigh, foot, toe] = ["actor", "upper", "ankle", "tip"].map(
    (name) => Object.assign(new Group(), { name }),
  );
  root.add(thigh);
  thigh.add(foot);
  foot.add(toe);
  thigh.position.y = 1;
  foot.position.y = -1;
  const options = {
    feet: [{ foot: "ankle", toe: "tip", thigh: "upper", height: 0 }],
  };
  assert.throws(() =>
    strideContact(root, 1, {
      feet: [{ foot: "ankle", toe: "unknown", height: 0 }],
    }),
  );
  const contact = strideContact(root, 1, options);
  const player = characterMotion(root, {
    idle: new AnimationClip("idle", 1, []),
    gaits: [{ clip: new AnimationClip("walk", 1, []), groundSpeed: 1 }],
    contact,
  });
  const step = (grounded = true) =>
    player.update(1 / 60, { speed: 1, grounded });
  step();
  root.position.x = 0.04;
  step();
  assert.ok(Math.abs(toe.getWorldPosition(new Vector3()).x) < 0.001);
  assert.ok(Math.abs(thigh.quaternion.z) > 0.01);
  player.resetContact();
  step(false);
  near(thigh.quaternion.z, 0);
  root.position.x = 4;
  step();
  near(thigh.quaternion.z, 0);
  root.position.x += 0.05;
  step();
  player.dispose();
  near(thigh.quaternion.z, 0);
});
for (const hz of [30, 60, 120])
  test("accelerate and brake without overshoot at " + hz + " Hz", () => {
    let speed = 0,
      left = 6,
      max = 0;
    const dt = 1 / hz;
    for (let i = 0; i < hz * 4 && left > 0; i++) {
      const move = travelStep(speed, 4, left, dt);
      assert.ok(move > 0 && move <= left);
      left -= move;
      speed = move / dt;
      max = Math.max(max, speed);
    }
    near(max, 4);
    near(left, 0);
    assert.ok(speed < 1);
    assert.equal(pivotCarry(4, 4, 0.1, dt), 0);
    assert.ok(
      pivotCarry(4, 4, Math.PI, dt) > 0 &&
        pivotCarry(4, 4, Math.PI, dt) < 4 * dt,
    );
  });

test("native speed plays a full stride for single and mixed libraries", () => {
  for (const scale of [1, 2])
    for (const library of [
      [{ clip: walk, groundSpeed: 1.3 }],
      [{ clip: jog, jog: true, groundSpeed: 2.8 }],
      gaits,
    ]) {
      for (const gait of library) {
        const p = characterMotion(new Group(), { idle, gaits: library, scale });
        p.update(0.4, { speed: gait.groundSpeed * scale });
        assert.equal(p.current().getClip(), gait.clip);
        near(p.current().getEffectiveWeight(), 1);
        near(p.current().timeScale, 1);
        p.dispose();
      }
    }
});
for (const hz of [30, 60, 120]) {
  test("held input brakes monotonically at " + hz + " Hz", () => {
    for (const target of [0, 1]) {
      let v = 4,
        x = 0;
      for (let i = 0; i < hz; i++) {
        const next = approachSpeed(v, target, 4, 1 / hz);
        assert.ok(
          next <= v && next >= target && v - next <= 4 / 0.34 / hz + 1e-9,
        );
        x += (next + v) / 2 / hz;
        v = next;
      }
      near(v, target);
      if (!target) assert.ok(Math.abs(x - 0.68) < 0.003);
    }
  });
  test(
    "preserve contact through strikes, stops and takeoff at " + hz + " Hz",
    () => {
      for (const event of ["hit", "air", "stop"]) {
        const root = new Group(),
          hip = new Group(),
          foot = new Group(),
          toe = new Group();
        hip.name = "pelvis";
        hip.position.y = 1.05;
        foot.name = "foot_l";
        toe.name = "ball_l";
        root.add(hip, foot);
        foot.add(toe);
        const p = characterMotion(root, {
          idle: new AnimationClip("rest", 1, []),
          gaits: [
            {
              clip: new AnimationClip("run", 1, []),
              jog: true,
              groundSpeed: 4,
            },
          ],
          contact: strideContact(root),
        });
        p.update(0.2, { speed: 4 });
        root.position.z = 0.06;
        p.update(0.02, { speed: 4 });
        const y = hip.position.y;
        assert.ok(y < 1.05);
        near(foot.position.z, -0.06);
        if (event === "hit")
          p.strike(new AnimationClip("hit", 1, []), { fade: 0.1 });
        const args = {
          speed: event === "stop" ? 0 : 4,
          grounded: event !== "air",
        };
        p.update(0, args);
        near(foot.position.z, -0.06);
        near(hip.position.y, y);
        for (let i = 0; i < hz * 0.2; i++) {
          const before = foot.position.z;
          p.update(1 / hz, args);
          assert.ok(
            foot.position.z >= before - 1e-7 &&
              foot.position.z - before < 0.035,
          );
        }
        near(foot.position.z, 0);
        near(hip.position.y, 1.05);
        p.dispose();
      }
    },
  );
}
