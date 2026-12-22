import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parts, corner, limits } from "../example/suspension/rig.js";
const w = JSON.parse(
  readFileSync("example/suspension/assets/cadManifest.json"),
).wheel;
const glbs = {};
for (const name of parts) {
  const b = readFileSync("example/suspension/assets/hero_" + name + ".glb");
  const len = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + len));
  // Node has no image decoder. Retain every vertex, node and export transform.
  delete j.textures;
  delete j.images;
  for (const m of j.materials) delete m.occlusionTexture;
  b.write(JSON.stringify(j).padEnd(len, " "), 20);
  const { scene } = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
    "",
  );
  glbs[name] = scene;
}
const rig = corner(w, glbs);
const point = () => new Vector3();
const pos = (o) => o.getWorldPosition(point());
// Evaluate the CAD meshes directly from their base positions and relative
// morphs so the clearance calculation is independent of Three's sampler.
function sample(mesh, i, vertex, delta) {
  const g = mesh.geometry;
  vertex.fromBufferAttribute(g.attributes.position, i);
  const targets = g.morphAttributes.position;
  if (targets) {
    assert.ok(g.morphTargetsRelative);
    for (let j = 0; j < targets.length; j++) {
      delta.fromBufferAttribute(targets[j], i);
      vertex.addScaledVector(delta, mesh.morphTargetInfluences[j]);
    }
  }
  return vertex;
}
function extreme(model, axis, sign) {
  let max = -Infinity;
  const vertex = point(),
    delta = point();
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      sample(mesh, i, vertex, delta).applyMatrix4(mesh.matrixWorld);
      max = Math.max(max, sign * vertex.dot(axis));
    }
  });
  return sign * max;
}
test("Caldera GLBs keep their anchors and clear both springs across combined travel and steering", () => {
  let worst = 0,
    minGap = Infinity,
    poses = 0;
  const check = (a, b) => {
    worst = Math.max(worst, a.distanceTo(b));
  };
  for (const angle of [
    ...Array.from(
      { length: 21 },
      (_, i) => limits.droop + (i * (limits.bump - limits.droop)) / 20,
    ),
    limits.rest,
  ]) {
    for (const yaw of [-0.44, -0.22, 0, 0.22, 0.44]) {
      const pose = rig.update(angle, yaw, poses * 0.13);
      rig.root.updateMatrixWorld(true);
      const axle = rig.arm.children[0].children[0];
      const normal = new Vector3(1, 0, 0).transformDirection(
        rig.hub.matrixWorld,
      );
      check(pos(rig.wheel), axle.localToWorld(new Vector3(2.76, 0.1, 0)));
      check(
        pos(rig.portal),
        pose.center.clone().addScaledVector(normal, -0.72),
      );
      const tyre = extreme(rig.wheel, normal, -1);
      for (const leg of rig.legs) {
        check(
          pos(leg.lower.children[0]),
          axle.localToWorld(new Vector3(1.18, 0.28, leg.top.z)),
        );
        check(pos(leg.upper.children[0]), leg.top);
        const separation = tyre - extreme(leg.spring, normal, 1);
        assert.ok(separation >= pose.gap - 1e-6 && pose.gap > 0);
        minGap = Math.min(minGap, separation);
      }
      poses++;
    }
  }
  console.log({ poses, worst, minGap });
  assert.ok(worst < 1e-6);
});
test("end stops, spring stroke, wheel spin and steering are independent", () => {
  const down = rig.update(-1, -1);
  assert.equal(down.angle, limits.droop);
  assert.equal(down.steer, -w.max_steer_rad);
  const rest = rig.update(limits.rest, 0);
  assert.equal(rest.travel, 0);
  const up = rig.update(1, 1);
  assert.equal(up.angle, limits.bump);
  assert.equal(up.steer, w.max_steer_rad);
  assert.ok(up.length < rest.length && rest.length < down.length);
  assert.ok(up.travel > 0 && down.travel < 0);
  const portal = rig.portal.getWorldQuaternion(rig.portal.quaternion.clone());
  rig.update(1, 1, 1.5);
  assert.ok(
    portal.angleTo(rig.portal.getWorldQuaternion(portal.clone())) < 1e-6,
  );
  assert.equal(rig.wheel.rotation.x, 1.5);
});
test("clearance sampling includes the changing spring pitch at both stops", () => {
  for (const angle of [limits.droop, limits.bump]) {
    rig.update(angle, 0);
    for (const leg of rig.legs) {
      let checked = 0;
      leg.spring.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const g = mesh.geometry;
        assert.ok(g.morphTargetsRelative);
        const delta = g.morphAttributes.position[0];
        const weight = mesh.morphTargetInfluences[0];
        assert.ok(angle === limits.droop ? weight > 0 : weight < 0);
        for (let i = 0; i < delta.count; i++) {
          if (delta.getY(i) < 900) continue;
          const base = g.attributes.position.getY(i);
          const expected = mesh.getVertexPosition(i, point());
          const measured = sample(mesh, i, point(), point());
          assert.ok(measured.distanceTo(expected) < 1e-6);
          assert.notEqual(measured.y, base);
          checked++;
        }
      });
      assert.ok(checked > 0);
    }
  }
});
