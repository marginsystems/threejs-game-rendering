import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
import { createHuman, profiles } from './runner.js';

const pos = (node) => new Vector3().setFromMatrixPosition(node.matrixWorld);
function inspect(p) {
  const a = createHuman(p),
    { bones: b, fit } = a;
  const feet = ['L', 'R'].map((id, i) => {
    const meshes = [];
    b['foot' + id].traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    assert(meshes.length > 0);
    return {
      name: i ? 'right' : 'left',
      ankle: b['foot' + id],
      knee: b['shin' + id],
      hip: b['thigh' + id],
      toe: b['toe' + id],
      history: [],
      meshes,
      anchors: [null, null],
    };
  });
  let maxError = 0,
    low = Infinity,
    gap = -Infinity,
    flex = 180,
    peak = 0,
    drift = 0,
    windows = 0;
  function sample() {
    for (const f of feet) {
      const { ankle, knee, hip, toe, name, history, meshes, anchors } = f;
      const top = pos(knee).sub(pos(hip)),
        bottom = pos(ankle).sub(pos(knee));
      maxError = Math.max(
        maxError,
        Math.abs(top.length() - fit.thigh),
        Math.abs(bottom.length() - fit.calf),
      );
      const normal = new Vector3(1, 0, 0).transformDirection(hip.matrixWorld);
      const bend =
        (Math.atan2(new Vector3().crossVectors(top, bottom).dot(normal), top.dot(bottom)) * 180) / Math.PI;
      flex = Math.min(flex, bend);
      if (history.length >= 4) peak = Math.max(peak, Math.abs(bend - 2 * history.at(-2) + history.at(-4)));
      history.push(bend);
      let y = Infinity;
      for (const mesh of meshes) {
        const m = mesh.matrixWorld.elements,
          xyz = mesh.geometry.attributes.position.array;
        for (let j = 0; j < xyz.length; j += 3)
          y = Math.min(y, m[1] * xyz[j] + m[5] * xyz[j + 1] + m[9] * xyz[j + 2] + m[13]);
      }
      low = Math.min(low, y);
      const planted = a.phase(name) !== 'SWING';
      if (planted) gap = Math.max(gap, y);
      // Near-floor heel and ball markers are independent during toe roll.
      for (const i of [0, 1]) {
        const marker = new Vector3(0, i ? -fit.ball : -fit.ankle, 0).applyMatrix4(
          (i ? toe : ankle).matrixWorld,
        );
        if (!planted || Math.abs(marker.y) > 0.003) {
          anchors[i] = null;
          continue;
        }
        const ref = (anchors[i] ??= { marker, age: 0 });
        if (ref.age === 6) windows++;
        if (ref.age++ >= 6)
          drift = Math.max(drift, Math.hypot(marker.x - ref.marker.x, marker.z - ref.marker.z));
      }
    }
  }
  function play(action, n) {
    a.drive(action);
    for (let i = 0; i < n; i++) {
      a.advance(1 / 120);
      sample();
    }
  }
  play('walk', 320);
  assert(Math.abs(a.speed - p.walk) < 0.03);
  play('run', 480);
  assert(Math.abs(a.speed - p.run) < 0.03);
  play('turn', 66);
  play('walk', 394);
  assert(!a.turning && Math.cos(a.heading) < -0.99);
  play('run', 270);
  play('turn', 58);
  play('stop', 300);
  assert(!a.turning && a.speed < 0.001);
  const rest = pos(a.root);
  for (let i = 0; i < 40; i++) a.advance(1 / 60);
  assert(pos(a.root).distanceTo(rest) < 0.015);
  play('walk', 220);
  play('stop', 240);
  const prior = a.heading;
  play('run', 280);
  play('turn', 660);
  assert(!a.turning && Math.cos(a.heading - prior) < -0.99 && Math.abs(a.speed - p.run) < 0.03);
  play('stop', 300);
  assert(a.speed < 0.001);
  const r = {
    name: p.name,
    maxLengthErrorMm: maxError * 1000,
    minShoeMm: low * 1000,
    maxStanceGapMm: gap * 1000,
    minKneeDegrees: flex,
    peakSecondDiffDegrees: peak,
    peakDriftMm: drift * 1000,
    windows,
  };
  console.log(JSON.stringify(r, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
  assert(maxError < 1e-6 && flex > 0 && gap < 0.001 && low > -0.001 && windows > 5);
  // Regression limits for these three flat-ground samples, not perceptual targets.
  assert(drift < 0.012 && peak < 10, 'Inspect sliding or abrupt knee motion on ' + p.name);
  a.dispose();
}
for (const p of Object.values(profiles)) inspect(p);

function atRate(hz) {
  const a = createHuman(profiles.sam, { x: -2, z: 3 });
  assert(Math.abs(a.travel.x + 2) < 1e-5 && Math.abs(a.travel.z - 3) < 1e-5);
  a.drive('walk', Math.PI / 4);
  for (let i = 0; i < 2 * hz; i++) a.advance(1 / hz);
  const p = pos(a.bones.footR);
  assert(a.travel.x > -2 && a.travel.z > 3);
  const gear = new Mesh();
  a.root.add(gear);
  let released = false;
  gear.geometry.addEventListener('dispose', () => (released = true));
  a.dispose();
  assert(!released);
  gear.geometry.dispose();
  gear.material.dispose();
  assert.throws(() => a.advance(1 / 60));
  return p;
}
const reference = atRate(60);
for (const hz of [30, 120, 144]) assert(reference.distanceTo(atRate(hz)) < 1e-6);
assert.throws(() => createHuman({ legs: -1 }));
assert.throws(() => createHuman({ hairStyle: 'typo' }));
assert.throws(() => createHuman({ unknown: 0 }));
