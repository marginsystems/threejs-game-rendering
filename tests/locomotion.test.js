import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Group, Quaternion, Vector3 } from 'three';
import {
  FOLLOW_THROUGH,
  LIMITS,
  Locomotion,
  MIXAMO,
  QUATERNIUS,
  TOLERANCE,
  TRANSITION,
  adopt,
  bakeStride,
  balanceInspector,
  centreOfMass,
  createMover,
  createRig,
  failures,
  gaitAt,
  inspector,
  jointAngles,
  limit,
  seam,
} from 'threejs-skills/locomotion';
import { profiles } from 'threejs-skills/people';

const D = Math.PI / 180;
const go = (speed, direction = 0, face = 0) => ({
  vx: Math.sin(direction * D) * speed,
  vz: Math.cos(direction * D) * speed,
  face: face === undefined ? undefined : face * D,
});
// The tread of the bundled shoe, in the frames of the foot and toe bones.
const across = (row) => row.flatMap(([z, y]) => [-0.05, -0.025, 0, 0.025, 0.05].map((x) => [x, y, z]));
const dense = (row, n) =>
  row
    .slice(1)
    .flatMap(([z, y], i) => Array.from({ length: n }, (_, k) => [row[i][0] + ((z - row[i][0]) * k) / n, row[i][1] + ((y - row[i][1]) * k) / n]))
    .concat([row.at(-1)]);
const SOLE = {
  foot: across(dense([[-0.056, 0.026], [-0.021, 0.006], [0, 0], [0.06, 0.006], [0.112, 0.004], [0.14, 0.002]], 3)).map(([x, y, z]) => [x, y - 0.085, z]),
  toe: across(dense([[0.005, -0.022], [0.041, -0.022], [0.075, -0.015], [0.088, 0.002]], 4)),
};

// Plays [second, command] steps and [second, jump] leaps and measures the finished pose. `spoil` edits
// the bones after the solver, the way a broken game would.
function play(steps, seconds, { body = {}, hz = 120, warm = 0, leaps = [], spoil, each } = {}) {
  const rig = createRig(body),
    motion = new Locomotion(rig.body),
    mover = createMover(),
    look = inspector(rig.bones, SOLE);
  rig.apply(motion.pose);
  let want = go(0);
  for (let i = 0; i < seconds * hz; i++) {
    for (const [at, command] of steps) if (Math.round(at * hz) === i) want = command;
    for (const [at, leap] of leaps) if (Math.round(at * hz) === i) motion.jump(leap);
    mover.update(1 / hz, want, motion.grip);
    rig.apply(motion.update(1 / hz, mover));
    spoil?.(rig, i, motion);
    if (i < warm * hz) continue;
    look.sample(1 / hz, { L: !motion.legs[0].swinging, R: !motion.legs[1].swinging });
    each?.({ rig, motion, mover, angles: look.angles });
  }
  return { ...look.report, rig, motion, mover };
}
const range = (list) => Math.max(...list) - Math.min(...list);

for (const direction of [0, 45, 90, 135, 180, -135, -90, -45])
  test(`steady walk and run towards ${direction} degrees`, () => {
    for (const speed of [1.2, 3]) assert.deepEqual(failures(play([[0, go(speed, direction)]], 5, { warm: 2 })), [], speed + ' m/s');
  });

test('steady movement from a stroll to a sprint', () => {
  for (const speed of [0.5, 0.9, 1.3, 1.5, 1.7, 1.8, 1.9, 2, 2.1, 2.3, 2.6, 3.6, 5, 6.4]) assert.deepEqual(failures(play([[0, go(speed)]], 5, { warm: 2.5 })), [], speed + ' m/s');
});

// Backwards and sideways the change from a walk to a run is the hardest place.
test('steady movement in every direction around the change from a walk to a run', () => {
  for (const direction of [0, 45, 90, 110, 135, 160, 180])
    for (const speed of [1.6, 1.8, 2, 2.2])
      assert.deepEqual(failures(play([[0, go(speed, direction)]], 4, { warm: 2.5 }), { ...TOLERANCE, snap: 850, jerk: 320 }), [], `${speed} m/s towards ${direction}`);
});

test('starts, stops, reversals and changes of direction', () => {
  const moves = {
    start: [[[0.5, go(3.6)]], 2.5],
    stop: [[[0, go(3.6)], [2, go(0)]], 4.5],
    'stop from a walk': [[[0, go(1.4)], [2, go(0)]], 4],
    'turn around at a run': [[[0, go(3.6, 0, 0)], [2, go(3.6, 180, 180)]], 5],
    'turn around at a walk': [[[0, go(1.4, 0, 0)], [2, go(1.4, 180, 180)]], 5],
    'sprint and brake': [[[0, go(1.3)], [2, go(6.4)], [4, go(1.3)]], 6],
    'turn on the spot': [[[1, go(0, 0, 120)], [3, go(0, 0, -100)]], 6],
  };
  for (const [name, [steps, seconds]] of Object.entries(moves)) assert.deepEqual(failures(play(steps, seconds), TRANSITION), [], name);
});

test('sudden changes between all directions with a fixed facing', () => {
  const steps = [0, 90, 180, -90, 45, -135].map((direction, i) => [i, go(3.2, direction)]);
  // The hardest case there is: the legs cross while the body turns back. The
  // thighs get a little more than in a normal cut, the joints keep their range.
  assert.deepEqual(failures(play(steps, 7), { ...TRANSITION, jerk: 350 }), []);
});

test('every bundled character walks, runs and stops', () => {
  for (const { name, legs, build, walk, run } of Object.values(profiles)) {
    const body = { legs, build };
    assert.deepEqual(failures(play([[0, go(walk)]], 4, { body, warm: 2 })), [], name + ' walk');
    assert.deepEqual(failures(play([[0, go(run)]], 4, { body, warm: 2 })), [], name + ' run');
    assert.deepEqual(failures(play([[0, go(run)], [2, go(0)]], 4, { body }), TRANSITION), [], name + ' stop');
  }
});

// Fukuchi 2017 for running, 28 runners. Clinical gait values for walking.
test('the gait stays close to measured people', () => {
  const measure = (speed) => {
    const list = [];
    const { motion } = play([[0, go(speed)]], 6, { warm: 3, each: ({ angles }) => list.push({ ...angles }) });
    const knee = list.map((a) => a.kneeFlexionL),
      hip = list.map((a) => a.hipFlexionL);
    return { stride: motion.gait.stride, cadence: motion.gait.cadence * 60, knee: Math.max(...knee), straight: Math.min(...knee), hip: [Math.min(...hip), Math.max(...hip)] };
  };
  const close = (value, wanted, off, name) => assert.ok(Math.abs(value - wanted) <= off, `${name} is ${value.toFixed(2)}, measured ${wanted}`);
  for (const [speed, stride, cadence, knee, flexion] of [
    [2.5, 1.86, 80.8, 93.5, 43.8],
    [3.5, 2.46, 85.7, 108.7, 52.8],
    [4.5, 2.96, 91.7, 119.1, 60.5],
  ]) {
    const got = measure(speed);
    close(got.stride, stride, 0.12 * stride, speed + ' m/s stride');
    close(got.cadence, cadence, 0.05 * cadence, speed + ' m/s cadence');
    close(got.knee, knee, 6, speed + ' m/s knee');
    close(got.hip[1], flexion, 9, speed + ' m/s hip flexion');
  }
  const walk = measure(1.3);
  close(walk.knee, 60, 7, 'walking knee');
  close(walk.hip[1], 30, 6, 'walking hip flexion');
  close(walk.cadence, 55, 4, 'walking cadence');
  assert.ok(walk.straight > 1, 'the knee never locks');
});

// Clark 2024: the thigh of a runner follows a sine wave, R2 above 0.94 on average
// over 154 trials at 3.1 to 10 m/s. A thigh that drops or snaps does not.
test('the thigh of a runner swings like a sine wave', () => {
  const hip = new Vector3(),
    knee = new Vector3();
  const fits = [3.1, 3.6, 5, 6.4].map((speed) => {
    const rows = [];
    let turns = 0,
      last = 0;
    play([[0, go(speed)]], 9, {
      warm: 5,
      each: ({ rig, motion }) => {
        if (motion.phase < last - 0.5) turns++;
        last = motion.phase;
        if (turns < 1 || turns > 4) return;
        rig.bones.thighL.getWorldPosition(hip);
        rig.bones.shinL.getWorldPosition(knee).sub(hip);
        rows.push([motion.phase * 2 * Math.PI, Math.atan2(knee.z, -knee.y)]);
      },
    });
    const sum = (f) => rows.reduce((total, row) => total + f(...row), 0) / rows.length,
      middle = sum((_, angle) => angle),
      c = 2 * sum((p, angle) => angle * Math.cos(p)),
      s = 2 * sum((p, angle) => angle * Math.sin(p));
    return 1 - sum((p, angle) => (angle - middle - c * Math.cos(p) - s * Math.sin(p)) ** 2) / sum((_, angle) => (angle - middle) ** 2);
  });
  assert.ok(fits.reduce((a, b) => a + b) / fits.length > 0.94 && Math.min(...fits) > 0.92, `fits ${fits.map((f) => f.toFixed(3))}`);
});

// Where the soles touch the floor, as [x, z].
const spot = new Vector3();
const contacts = (bones) =>
  ['L', 'R'].flatMap((id) =>
    ['foot', 'toe'].flatMap((bone) =>
      SOLE[bone].flatMap((point) => {
        bones[bone + id].localToWorld(spot.set(...point));
        return spot.y < 0.006 ? [[spot.x, spot.z]] : [];
      }),
    ),
  );

// Orendurff 2004: from 0.7 to 1.6 m/s the centre of mass rises 2.7 to 4.8 cm
// and sways 7.0 to 3.8 cm. The bands are two standard deviations wide.
test('the weight moves over the feet as it does in people', () => {
  const weigh = (steps, seconds, warm, ahead = 0) => {
    const at = [];
    let look;
    play(steps, seconds, {
      warm,
      each: ({ rig, mover }) => {
        look ??= balanceInspector(rig.bones);
        look.sample(1 / 120, contacts(rig.bones).map(([x, z]) => [x, z - ahead]));
        const c = centreOfMass(rig.bones);
        at.push([100 * (c.x - mover.x), 100 * c.y]);
      },
    });
    return { ...look.report, sway: range(at.map((p) => p[0])), rise: range(at.map((p) => p[1])) };
  };
  const slow = weigh([[0, go(0.7)]], 6, 3),
    fast = weigh([[0, go(1.6)]], 6, 3);
  assert.ok(slow.rise > 1.7 && slow.rise < 3.8 && fast.rise > 3 && fast.rise < 6.7, `rise ${slow.rise} and ${fast.rise} cm`);
  assert.ok(slow.sway > 4.3 && slow.sway < 9.7 && fast.sway > 1 && fast.sway < 6.7 && fast.sway < slow.sway, `sway ${slow.sway} and ${fast.sway} cm`);
  // Nothing pulls a walker or a runner down to the floor.
  for (const speed of [0.7, 1.6, 3.6]) assert.equal(weigh([[0, go(speed)]], 6, 3).pull, 0, `${speed} m/s`);
  const stand = weigh([[0, go(0)]], 3, 1);
  assert.ok(stand.lean === 0 && stand.tip === 0, 'a standing body rests on its feet');
  const run = weigh([[0, go(3.6)]], 6, 3);
  assert.ok(run.peak > 2 && run.peak < 3.2, `a run presses ${run.peak} times the weight`);
  // The same body 30 cm in front of its feet would fall on its face.
  const falls = weigh([[0, go(0)]], 3, 1, 0.3);
  assert.ok(falls.lean > 0.01, `a falling pose is caught, ${falls.lean}`);
});

// Standing, on both feet or on one, and out of a walk or a run. `hover` is the
// force on a body in the air that gravity does not explain, `peak` the hardest
// landing or push in body weights.
const LEAPS = {
  'on the spot': [0, { height: 0.35 }],
  'high, on the spot': [0, { height: 0.55 }, { snap: 1300 }],
  'four in a row': [0, { height: 0.2, times: 4 }],
  'five hops on the left leg': [0, { height: 0.1, feet: 'left', times: 5 }],
  'three hops on the right leg': [0, { height: 0.18, feet: 'right', times: 3 }, { snap: 1300, jerk: 330 }],
  'hops while walking': [1, { height: 0.1, feet: 'left', times: 5 }],
  'out of a walk': [1.3, { height: 0.3 }],
  'out of a run': [3.5, { height: 0.3 }, { hover: 1.2 }],
  'low, out of a run': [3, { height: 0.15 }, { hover: 0.7 }],
  // A long jumper leaves the board in a tenth of a second.
  'out of a sprint': [6, { height: 0.4 }, { snap: 1700, jerk: 450, hover: 1.6, peak: 8 }],
  sideways: [1.5, { height: 0.25 }, { hover: 0.5 }, 90],
  backwards: [1.5, { height: 0.2 }, { hover: 0.5 }, 180],
};
for (const [name, [speed, leap, more, direction]] of Object.entries(LEAPS))
  test('jumps ' + name, () => {
    const heights = [];
    let look, flying, floor;
    const report = play([[0, go(speed, direction)]], 6, {
      leaps: [[1.5, leap]],
      each: ({ rig, motion }) => {
        look ??= balanceInspector(rig.bones);
        look.sample(1 / 120, contacts(rig.bones));
        const { y } = centreOfMass(rig.bones),
          now = motion.airborne && !!(motion.leap ?? motion.bound);
        if (now && !flying) heights.push(0), (floor = y);
        if (now) heights.push(Math.max(heights.pop(), y - floor));
        flying = now;
      },
    });
    const { hover, peak, ...limits } = { ...TRANSITION, hover: 0.4, peak: 6.6, ...more };
    assert.deepEqual(failures(report, limits), []);
    assert.equal(heights.length, leap.times ?? 1, 'times in the air');
    for (const top of heights) assert.ok(Math.abs(top - leap.height) < 0.01 + 0.1 * leap.height, `rises ${top.toFixed(3)} m instead of ${leap.height}`);
    assert.ok(look.report.hover < hover, `force in the air ${look.report.hover}`);
    assert.ok(look.report.peak < peak, `lands or pushes with ${look.report.peak} times the weight`);
  });

// Before the jump, during the push and in the air, on the spot, at a walk and at
// a run, with both feet and hopping.
test('jumps while turning', () => {
  const leaps = [{ height: 0.3 }, { height: 0.15, feet: 'left', times: 2 }];
  for (const speed of [0, 1.3, 3.5])
    for (const turn of [45, 90])
      for (const start of [1, 1.4, 1.7])
        for (const leap of leaps) {
          const report = play([[0, go(speed)], [start, go(speed, turn, turn)]], 4.5, { leaps: [[1.3, leap]] });
          const limits = { ...TRANSITION, slide: 0.07, clash: 0.03, snap: 1700, range: 1, jerk: 500 };
          assert.deepEqual(failures(report, limits), [], `${speed} m/s, ${turn} degrees at ${start} s, ${leap.feet ?? 'both'}`);
        }
});

test('no jump is forgotten, whether the body stands, sets off or stops', () => {
  for (const speed of [0, 0.2, 0.35, 0.5, 0.8, 1.5, 3.5])
    for (const direction of [0, 90, 180])
      for (const feet of [undefined, 'left', 'right'])
        for (const [before, after] of [[speed, speed], [0, speed], [speed, 0]]) {
          let up = false;
          play([[0, go(before, direction)], [2, go(after, direction)]], 4.2, {
            leaps: [[2, { height: 0.25, feet }]],
            each: ({ motion }) => (up ||= motion.airborne && !!(motion.leap ?? motion.bound)),
          });
          assert.ok(up, `${before} to ${after} m/s, ${direction} degrees, ${feet ?? 'both'}`);
        }
});

test('no jump when none is asked for', () => {
  play([[0, go(0)]], 2, { leaps: [[0.5, { times: 0 }]], each: ({ motion }) => assert.ok(!motion.airborne && !motion.leap) });
});

// Nobody plays like this. The body still has to stay in one piece.
test('random jumps, turns and changes of speed', () => {
  for (let run = 0; run < 24; run++) {
    let seed = run * 7919 + 13;
    const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff,
      pick = (list) => list[Math.floor(random() * list.length)],
      steps = [],
      leaps = [];
    for (let t = 0; t < 10; t += 0.5 + random()) steps.push([t, go(random() * 6, random() * 360, random() < 0.5 ? 0 : random() * 360)]);
    for (let t = 0.3; t < 10; t += 0.3 + random()) leaps.push([t, { height: 0.05 + 0.5 * random(), feet: pick([undefined, undefined, 'left', 'right']), times: 1 + Math.floor(random() * 3) }]);
    const report = play(steps, 10, {
      hz: pick([30, 60, 120, 144]),
      body: { legs: 0.88 + 0.24 * random() },
      leaps,
      each: ({ motion }) => {
        const { y } = motion.pose.position;
        assert.ok(y > 0.35 && y < 1.9, `run ${run}: hips at ${y}`);
      },
    });
    assert.ok(report.sink < 0.02, `run ${run} sinks ${report.sink}`);
    assert.ok(report.range < 20, `run ${run} bends ${report.rangeJoint} ${report.range} degrees too far`);
  }
});

test('a jump that is called off ends with the next landing', () => {
  const { motion } = play([], 3, { leaps: [[0.5, { height: 0.15, times: 50 }]], each: ({ motion }) => motion.time > 2 && motion.land() });
  assert.ok(!motion.airborne && !motion.leap);
});

test('a reset leaves nothing of the movement before', () => {
  const pose = (motion) => Object.values(motion.pose.world).flatMap((q) => q.toArray()).concat(motion.pose.position.toArray());
  const { body } = createRig(),
    fresh = new Locomotion(body),
    used = new Locomotion(body),
    mover = createMover();
  for (let i = 0; i < 400; i++) used.update(1 / 120, mover.update(1 / 120, go(i < 200 ? 4 : 0, i)));
  // Caught in the middle of a step with a heel in the air.
  for (const leg of used.legs) leg.held = 0.4;
  used.reset();
  pose(used).forEach((x, i) => assert.ok(Math.abs(x - pose(fresh)[i]) < 1e-9));
});

test('a thrown body needs no ground, however uneven the frames are', () => {
  const rig = createRig(),
    weight = balanceInspector(rig.bones);
  let time = 0;
  for (let i = 0; i < 60; i++) {
    const dt = i % 7 === 3 ? 0.1 : 1 / 60;
    time += dt;
    rig.root.position.y = 5 + 3 * time - 0.5 * 9.81 * time * time;
    weight.sample(dt, []);
  }
  assert.ok(weight.report.hover < 1e-3, `force in the air ${weight.report.hover}`);
});

test('longer legs take longer and slower steps at the same speed', () => {
  const short = gaitAt(3.5, 0.84),
    tall = gaitAt(3.5, 1.02);
  assert.ok(tall.stride > short.stride && tall.cadence < short.cadence);
});

test('the trunk turns against the pelvis, the head stays level and the arms follow through', () => {
  const rows = { pelvis: [], chest: [], head: [], shoulder: [], elbow: [], wrist: [] };
  const yaw = (q) => {
    const v = new Vector3(0, 0, 1).applyQuaternion(q);
    return Math.atan2(v.x, v.z) / D;
  };
  let hz = 120,
    period = 0;
  play([[0, go(3.5)]], 6, {
    warm: 3,
    each: ({ motion, angles }) => {
      const { world } = motion.pose;
      period = hz / motion.gait.cadence;
      rows.pelvis.push(yaw(world.hips));
      rows.chest.push(yaw(world.chest));
      rows.head.push(yaw(world.head));
      rows.shoulder.push(angles.shoulderFlexionL);
      rows.elbow.push(angles.elbowFlexionL);
      rows.wrist.push(angles.wristFlexionL);
    },
  });
  const mean = (list) => list.reduce((a, b) => a + b) / list.length;
  const [p, c] = [mean(rows.pelvis), mean(rows.chest)];
  assert.ok(rows.pelvis.reduce((sum, x, i) => sum + (x - p) * (rows.chest[i] - c), 0) < 0, 'pelvis and chest counter-rotate');
  assert.ok(range(rows.head) < 0.35 * range(rows.chest), 'the head stays on the target');
  // Time of the first harmonic within the stride, as a share of the stride.
  const lag = (list) => {
    const n = Math.round(period);
    let re = 0,
      im = 0;
    for (let i = 0; i < n; i++) {
      re += list[i] * Math.cos((2 * Math.PI * i) / n);
      im += list[i] * Math.sin((2 * Math.PI * i) / n);
    }
    return Math.atan2(im, re) / (2 * Math.PI);
  };
  const after = (a, b) => (((lag(b) - lag(a)) % 1) + 1.5) % 1 - 0.5;
  assert.ok(after(rows.shoulder, rows.elbow) > 0.01, 'the elbow follows the shoulder');
  assert.ok(FOLLOW_THROUGH.shoulder < FOLLOW_THROUGH.elbow && FOLLOW_THROUGH.elbow < FOLLOW_THROUGH.wrist);
});

test('the pose does not depend on the frame rate', () => {
  const steps = [[0, go(1.3)], [1, go(3.6)], [2.5, go(2, 90)]];
  const [a, ...others] = [120, 60, 30, 24].map((hz) => play(steps, 4, { hz }).motion.pose);
  for (const b of others) {
    assert.ok(a.position.distanceTo(b.position) < 0.012, 'position');
    for (const key in a.world) assert.ok(a.world[key].angleTo(b.world[key]) < 4 * D, key);
  }
});

test('a baked stride closes without a jump', () => {
  for (const [speed, heading] of [[0.8, 0], [1.3, 0], [1.9, 0], [3.6, 0], [6, 0], [1.2, 90], [2.5, 90], [2.5, 180]]) {
    const clip = bakeStride(createRig(), { speed, heading: heading * D });
    const { pose, rate } = seam(clip);
    assert.ok(pose < 0.1, `${speed} m/s, pose ${pose}`);
    // Sideways one leg leads and lands harder than the other, so the landing on
    // the seam has no twin inside the clip.
    assert.ok(rate < (heading % 180 ? 1 : 0.5), `${speed} m/s, rate ${rate}`);
    assert.ok(clip.userData.drift < 0.2, `${speed} m/s, the loop goes on ${clip.userData.drift} degrees off`);
    // Joining the ends hides a stride that was timed wrong, so check what it hid.
    assert.ok(clip.userData.residual < 0.003, `${speed} m/s, the stride misses its start by ${clip.userData.residual}`);
  }
});

// A check that never fails proves nothing. Break the pose and expect the alarm.
test('each check catches the fault it is there for', () => {
  const run = [[0, go(3)]];
  const caught = (spoil, key) => {
    const list = failures(play(run, 4, { warm: 2, spoil }));
    assert.ok(list.some((line) => line.startsWith(key + ' ')), `${key} was not caught: ${list}`);
  };
  caught((rig, i) => (rig.bones.hips.position.x += 0.05 * Math.sin(i / 20)), 'slide');
  caught((rig) => (rig.bones.hips.position.y -= 0.01), 'sink');
  caught((rig) => (rig.bones.hips.position.y += 0.01), 'float');
  const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 12 * D);
  caught((rig, i) => i % 90 === 0 && rig.bones.shinL.quaternion.multiply(turn), 'snap');
  const back = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -40 * D);
  caught((rig) => rig.bones.shinL.quaternion.multiply(back), 'range');
  const nod = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 20 * D);
  caught((rig) => rig.bones.head.quaternion.multiply(nod), 'headTilt');
  // A knee that leans over into the other leg.
  const over = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -14 * D);
  caught((rig) => rig.bones.thighL.quaternion.premultiply(over), 'clash');
  // A thigh that is thrown forward and back ten times a second.
  const kick = new Quaternion();
  caught((rig, i) => rig.bones.thighL.quaternion.multiply(kick.setFromAxisAngle(new Vector3(1, 0, 0), 5 * D * Math.sin((i / 120) * 20 * Math.PI))), 'jerk');
  // A stride that speeds up towards its end comes back to the start with a jerk.
  const warped = bakeStride(createRig(), { speed: 3 });
  for (const track of warped.tracks) {
    const size = track.values.length / track.times.length,
      n = track.times.length,
      old = track.values.slice();
    for (let i = 0; i < n; i++) {
      const at = ((i / (n - 1)) ** 2) * (n - 1),
        from = Math.min(n - 2, Math.floor(at));
      const row = Array.from({ length: size }, (_, k) => old[from * size + k] + (at - from) * (old[(from + 1) * size + k] - old[from * size + k]));
      const length = size === 4 ? Math.hypot(...row) : 1;
      row.forEach((x, k) => (track.values[i * size + k] = x / length));
    }
  }
  assert.ok(seam(warped).pose < 0.1 && seam(warped).rate > 0.5, 'a jerk at the seam is caught');
  const clip = bakeStride(createRig(), { speed: 3 });
  for (const track of clip.tracks) {
    const size = track.values.length / track.times.length;
    track.times = track.times.slice(0, -4);
    track.values = track.values.slice(0, -4 * size);
  }
  assert.ok(seam(clip).pose > 1, 'a cut loop is caught');
});

test('joint limits ease in and hold', () => {
  for (const [name, [low, high]] of Object.entries(LIMITS)) {
    assert.ok(limit(name, high + 500) <= high && limit(name, low - 500) >= low, name);
    const middle = (low + high) / 2;
    assert.equal(limit(name, middle), middle);
  }
});

// A character in an A-pose whose bones point along +Y, as a clip library
// exports them. Nothing in it matches our own rest pose. With `centimetres` the
// bones sit under a turned node with scale 0.01, as in a converted FBX.
function stranger(names, centimetres) {
  const root = new Group(),
    armature = new Group();
  root.add(armature);
  if (centimetres) {
    armature.scale.setScalar(0.01);
    armature.rotation.x = -Math.PI / 2;
  }
  const place = { pelvis: [0, 0.96, 0], spine_01: [0, 1.06, 0], spine_02: [0, 1.18, 0], spine_03: [0, 1.3, 0], neck_01: [0, 1.5, 0], Head: [0, 1.6, 0.02] };
  const parent = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', Head: 'neck_01' };
  for (const [id, s] of [['l', 1], ['r', -1]]) {
    const limb = (names, points) => names.forEach((name, i) => {
      place[name + id] = [s * points[i][0], points[i][1], points[i][2]];
      parent[name + id] = i ? names[i - 1] + id : name === 'thigh_' ? 'pelvis' : 'spine_03';
    });
    limb(['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'], [[0.04, 1.44, 0], [0.18, 1.44, 0], [0.36, 1.24, 0], [0.53, 1.06, 0.04]]);
    limb(['thigh_', 'calf_', 'foot_', 'ball_'], [[0.1, 0.93, 0], [0.11, 0.51, 0.01], [0.12, 0.09, -0.02], [0.13, 0.02, 0.12]]);
  }
  const bones = {};
  root.updateMatrixWorld(true);
  for (const name in place) {
    const bone = (bones[name] = new Bone());
    bone.name = name;
    (bones[parent[name]] ?? armature).add(bone);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 2, 3).normalize(), name.length * 0.7);
    bone.parent.updateMatrixWorld(true);
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(turn));
    bone.position.copy(bone.parent.worldToLocal(new Vector3(...place[name])));
    bone.updateMatrixWorld(true);
  }
  for (const [key, name] of Object.entries(QUATERNIUS)) if (key !== 'between') bones[name].name = names[key];
  bones.spine_02.name = Object.keys(names.between)[0];
  return { root, bones };
}

for (const [family, names, centimetres] of [['Quaternius', QUATERNIUS, false], ['Mixamo', MIXAMO, true]])
  test(`a ${family} character takes over the motion with its own proportions`, () => {
    const { root, bones } = stranger(names, centimetres),
      rig = adopt(root, names),
      motion = new Locomotion(rig.body),
      mover = createMover();
    const at = (name) => bones[name].getWorldPosition(new Vector3());
    const length = (a, b) => at(a).distanceTo(at(b));
    const [thigh, calf] = [length('thigh_l', 'calf_l'), length('calf_l', 'foot_l')];
    const was = {};
    let slip = 0,
      lowest = Infinity;
    for (let i = 0; i < 480; i++) {
      mover.update(1 / 120, go(i < 240 ? 1.3 : 3.2));
      rig.apply(motion.update(1 / 120, mover));
      root.updateMatrixWorld(true);
      motion.legs.forEach((leg, k) => {
        const ball = at(k ? 'ball_r' : 'ball_l');
        lowest = Math.min(lowest, ball.y);
        // Flat on the ground the ball of the foot has to stand still.
        if (!leg.swinging && leg.contact === 'flat' && was[k]) slip = Math.max(slip, Math.hypot(ball.x - was[k].x, ball.z - was[k].z));
        was[k] = !leg.swinging && leg.contact === 'flat' ? ball : null;
      });
    }
    assert.ok(Math.abs(length('thigh_l', 'calf_l') - thigh) < 1e-6 && Math.abs(length('calf_l', 'foot_l') - calf) < 1e-6);
    assert.ok(slip < 5e-4, 'slip ' + slip);
    assert.ok(lowest > 0.015, 'lowest ball ' + lowest);
    assert.ok(at('Head').y > 1.4 && Math.abs(at('Head').z - mover.z) < 0.35, `the character moves with the mover, head at ${at('Head').y.toFixed(3)}, off by ${(at('Head').z - mover.z).toFixed(3)}`);
    assert.throws(() => adopt(new Group()), /no bone named/);
  });

test('the joint angles read the right way round', () => {
  const { rig } = play([[0, go(3)]], 0.1);
  for (const bone of Object.values(rig.bones)) bone.quaternion.identity();
  rig.bones.shinL.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 30 * D);
  rig.bones.thighL.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -20 * D);
  const angles = jointAngles(rig.bones);
  assert.ok(Math.abs(angles.kneeFlexionL - 30) < 1e-6 && Math.abs(angles.hipFlexionL - 20) < 1e-6);
  assert.ok(TOLERANCE.snap < TRANSITION.snap);
});
