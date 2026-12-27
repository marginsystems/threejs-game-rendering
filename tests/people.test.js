import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createPerson, profiles } from 'threejs-skills/people';
import { createRig } from 'threejs-skills/locomotion';
import { handWeights } from '../skills/threejs-character-animation/assets/people/hand.js';

const STEP = 1 / 60,
  DETAIL = 0.35;
const skins = (actor) => actor.root.children.filter((o) => o.isSkinnedMesh);
const triangles = (actor) => {
  let n = 0;
  actor.root.traverse((o) => {
    if (o.isMesh) n += (o.geometry.index ?? o.geometry.getAttribute('position')).count / 3;
  });
  return n;
};
// Where the corners of a mesh are in the current pose.
const posed = (mesh, every = 7) => {
  const out = [];
  mesh.skeleton.update();
  for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += every) out.push(mesh.getVertexPosition(i, new Vector3()));
  return out;
};
const people = Object.fromEntries(Object.entries(profiles).map(([id, p]) => [id, createPerson(p, { detail: DETAIL })]));

test('every person has a whole body with sound numbers', () => {
  for (const [id, actor] of Object.entries(people)) {
    assert.deepEqual(skins(actor).map((m) => m.name).sort(), ['Ears', 'Face', 'Hand L', 'Hand R', 'Head', 'Shirt', 'Shorts', 'Skin', 'Socks'], id);
    assert.ok(triangles(actor) < 110000, id + ' has ' + triangles(actor) + ' triangles');
    for (const mesh of skins(actor)) {
      for (const name of ['position', 'normal', 'color', 'skinWeight']) assert.ok(mesh.geometry.getAttribute(name).array.every(Number.isFinite), id + ' ' + mesh.name + ' ' + name);
      const w = mesh.geometry.getAttribute('skinWeight');
      for (let i = 0; i < w.count; i++) assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 1e-4, id + ' ' + mesh.name);
    }
  }
});

test('triangles face outward', () => {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3();
  for (const [id, actor] of Object.entries(people))
    for (const mesh of skins(actor)) {
      const { index } = mesh.geometry,
        p = mesh.geometry.getAttribute('position'),
        normal = mesh.geometry.getAttribute('normal');
      let folded = 0;
      for (let i = 0; i < index.count; i += 3) {
        const [j, k, l] = [0, 1, 2].map((q) => index.getX(i + q));
        a.fromBufferAttribute(p, j);
        b.fromBufferAttribute(p, k).sub(a);
        c.fromBufferAttribute(p, l).sub(a);
        const face = b.cross(c);
        n.fromBufferAttribute(normal, j).add(c.fromBufferAttribute(normal, k)).add(c.fromBufferAttribute(normal, l));
        if (face.length() > 1e-9 && face.dot(n) < 0) folded++;
      }
      assert.ok(folded <= 0.01 * (index.count / 3), id + ' ' + mesh.name + ': ' + folded + ' of ' + index.count / 3);
    }
});

test('no mesh has a hole', () => {
  // Open sides joined to rings. A neckline is a long ring, a hole a short one.
  const rings = (mesh) => {
    const { index } = mesh.geometry,
      p = mesh.geometry.getAttribute('position'),
      sides = new Map(),
      next = new Map(),
      length = new Map();
    for (let i = 0; i < index.count; i += 3)
      for (let q = 0; q < 3; q++) {
        const [a, b] = [index.getX(i + q), index.getX(i + ((q + 1) % 3))].sort((v, w) => v - w),
          key = a + '_' + b;
        sides.set(key, sides.has(key) ? null : [a, b]);
      }
    const first = (v) => {
      while (next.has(v)) v = next.get(v);
      return v;
    };
    const open = [...sides.values()].filter(Boolean);
    for (const [a, b] of open) if (first(a) !== first(b)) next.set(first(a), first(b));
    for (const [a, b] of open) length.set(first(a), (length.get(first(a)) ?? 0) + new Vector3().fromBufferAttribute(p, a).distanceTo(new Vector3().fromBufferAttribute(p, b)));
    return [...length.values()];
  };
  // Thin places such as the back of a hand once lost a few triangles at full detail.
  const close = createPerson(profiles.miles, { detail: 1 });
  for (const actor of [close, ...Object.values(people)])
    for (const mesh of skins(actor)) for (const ring of rings(mesh)) assert.ok(ring > 0.06, actor.profile.name + ' ' + mesh.name + ' has a hole, ' + (1000 * ring).toFixed(0) + ' mm around');
  close.dispose();
});

test('no body is too large for the space it is built in', () => {
  const sizes = [
    { build: 1.12, legs: 1.12, weight: 1.25, muscle: 1.25, loose: 1.5 },
    { build: 0.88, legs: 0.88, weight: 0.9, muscle: 0.7, loose: 0.4, figure: 1 },
  ];
  for (const size of sizes) {
    const actor = createPerson({ ...profiles.kit, ...size }, { detail: DETAIL });
    for (const mesh of skins(actor)) {
      // The scalp uses this attribute for the hair.
      if (['Head', 'Face', 'Ears'].includes(mesh.name)) continue;
      const { index } = mesh.geometry,
        edge = mesh.geometry.getAttribute('edge'),
        sides = new Map();
      for (let i = 0; i < index.count; i += 3)
        for (let q = 0; q < 3; q++) {
          const [a, b] = [index.getX(i + q), index.getX(i + ((q + 1) % 3))],
            key = Math.min(a, b) + '_' + Math.max(a, b);
          sides.set(key, (sides.get(key) ?? 0) + 1);
        }
      // An open side lies on a cut that was asked for, on the inside of a hem or,
      // for a sock, inside the shoe.
      const height = mesh.geometry.getAttribute('position');
      for (const [key, times] of sides)
        if (times === 1) for (const v of key.split('_').map(Number)) assert.ok(edge.getX(v) < 1e-6 || (mesh.name === 'Socks' && height.getY(v) < 0.09), mesh.name + ' ends in the air at ' + height.getY(v).toFixed(2));
    }
    actor.dispose();
  }
});

test('the body stands on the floor and stays in one piece while it runs', () => {
  for (const [id, actor] of Object.entries(people)) {
    for (let i = 0; i < 60; i++) actor.update(STEP, { vx: 0, vz: 0, face: 0 });
    const head = skins(actor).find((m) => m.name === 'Head');
    const top = Math.max(...posed(head).map((p) => p.y));
    assert.ok(top > 1.5 && top < 2, id + ' is ' + top.toFixed(2) + ' m tall');
    for (let i = 0; i < 90; i++) actor.update(STEP, { vx: 0, vz: actor.profile.run, face: 0 });
    const { x, z } = actor.travel;
    for (const mesh of skins(actor))
      for (const p of posed(mesh)) {
        assert.ok(p.y > -0.01 && p.y < 2, id + ' ' + mesh.name + ' at height ' + p.y.toFixed(2));
        assert.ok(Math.hypot(p.x - x, p.z - z) < 1.2, id + ' ' + mesh.name + ' left the body');
      }
  }
});

test('the forearm, the hand and the fingers share every point of the hand', () => {
  const { root, bones } = createRig();
  root.updateMatrixWorld(true);
  const world = Object.fromEntries(Object.entries(bones).map(([id, bone]) => [id, bone.matrixWorld]));
  for (const id of ['L', 'R']) {
    const weigh = handWeights(world, id, 1),
      wrist = new Vector3().setFromMatrixPosition(world['hand' + id]);
    let shared = 0;
    for (let x = -0.05; x <= 0.05; x += 0.004)
      for (let y = -0.2; y <= 0.05; y += 0.004)
        for (let z = -0.05; z <= 0.09; z += 0.004) {
          const list = weigh(wrist.x + x, wrist.y + y, wrist.z + z);
          assert.ok(Math.abs(list.reduce((sum, [, w]) => sum + w, 0) - 1) < 1e-9);
          if (list.length > 2 && list.some(([bone]) => bone === 'lower' + id)) shared++;
        }
    assert.ok(shared > 0, 'no point near the thumb has all three');
  }
});

test('hands close, eyes blink and look', () => {
  const actor = people.ada,
    finger = actor.bones.handL.children.find((b) => b.name === 'index1L'),
    lid = actor.bones.head.children.find((b) => b.name === 'lidL'),
    eye = actor.bones.head.children.find((b) => b.name === 'eyeL'),
    still = { vx: 0, vz: 0, face: 0 };
  actor.grasp = 0;
  actor.update(STEP, still);
  const open = finger.quaternion.clone();
  actor.grasp = 1;
  actor.update(STEP, still);
  assert.ok(open.angleTo(finger.quaternion) > 0.5);
  let shut = 0;
  for (let i = 0; i < 600; i++) {
    actor.update(STEP, still);
    shut = Math.max(shut, lid.rotation.x);
  }
  assert.ok(shut > 0.6, 'ten seconds without a blink');
  actor.look = [0.5, 0];
  actor.update(STEP, still);
  assert.ok(eye.rotation.y > 0.4);
});

test('a profile refuses what it does not know', () => {
  assert.throws(() => createPerson({ hat: true }), /Unknown character property hat/);
  assert.throws(() => createPerson({ build: 2 }), /build must be in/);
  assert.throws(() => createPerson({ hairStyle: 'mohawk' }), /hairStyle/);
  assert.throws(() => createPerson({}, { detail: 0 }), /detail/);
});
