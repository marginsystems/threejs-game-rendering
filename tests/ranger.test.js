import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { rangerWorkBoots } from "../skills/threejs-character-animation/assets/ranger-soles.js";
import { fitClip } from "../example/motion/fit.js";
async function load(name) {
  const b = readFileSync("example/motion/assets/" + name + ".glb");
  const size = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + size));
  for (const mesh of j.meshes ?? [])
    for (const prim of mesh.primitives) delete prim.material;
  delete j.images;
  delete j.materials;
  delete j.textures;
  b.write(JSON.stringify(j).padEnd(size, " "), 20);
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), "");
}
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  characterMotion,
  proceduralStride,
  strideContact,
} from "threejs-skills/motion";
test("Ranger skin, animation targets and support-foot drift", async () => {
  const [{ scene: root }, { scene: outfit }, ...takes] = await Promise.all(
    [
      "man",
      "ranger",
      "Idle_Loop",
      "Walk_Loop",
      "Jog_Fwd_Loop",
      "Punch_Cross",
    ].map(load),
  );
  const joints = (m) => m.skeleton.bones.map((b) => b.name);
  assert.deepEqual(
    joints(root.getObjectByName("Eyes")),
    joints(outfit.getObjectByName("Ranger_Feet")),
  );
  const [idle, walk, jog, punch] = takes.map((t) => {
    const fit = fitClip(t.animations[0], t.scene, root);
    assert.equal(fit.tracks.length, t.animations[0].tracks.length);
    return fit;
  });
  function drift(plant) {
    root.position.z = 0;
    const player = characterMotion(root, {
      idle,
      gaits: [
        { clip: walk, groundSpeed: 1.04 },
        { clip: jog, groundSpeed: 6, jog: true },
      ],
      contact: plant ? strideContact(root) : null,
    });
    const foot = root.getObjectByName("ball_l"),
      pos = new T.Vector3();
    let last = null,
      total = 0;
    for (let i = 0; i < 240; i++) {
      root.position.z += 1.04 / 60;
      player.update(1 / 60, { speed: 1.04 });
      foot.getWorldPosition(pos);
      if (i > 60 && pos.y < 0.045) {
        if (last) total += last.distanceTo(pos.clone().setY(0));
        last = pos.clone().setY(0);
      } else last = null;
    }
    player.update(0.3, { speed: 4.6 });
    player.strike(punch);
    player.update(0.15);
    assert.ok(Number.isFinite(foot.getWorldPosition(pos).y));
    player.dispose();
    return total;
  }
  const raw = drift(false),
    corrected = drift(true);
  console.log("Ranger stance travel in metres", { raw, corrected });
  assert.ok(corrected < raw);
});

test("clip-free Ranger walk and run keep the visible work boot soles planted", async () => {
  const [{ scene: root }, { scene: outfit }] = await Promise.all(["man", "ranger"].map(load));
  const body = root.getObjectByName("Eyes");
  const boots = outfit.getObjectByName("Ranger_Feet");
  boots.bind(body.skeleton, body.bindMatrix);
  body.parent.add(boots);
  const source = boots.geometry;
  boots.geometry = rangerWorkBoots(boots);
  assert.notEqual(boots.geometry, source);
  // Heel, instep, ball and toe samples on the two exported meshes.
  const samples = [[9, 7433, 7396, 225, 7371], [314, 8214, 8179, 528, 8152]];
  const driver = proceduralStride(root, { soleHeight: 0.09 });
  const dt = 1 / 120;
  for (const speed of [1.55, 3.7]) {
    const windows = [0, 0], anchors = [null, null];
    let peak = 0, minY = Infinity;
    for (let n = 0; n < 480; n++) {
      root.position.z += speed * dt;
      driver.update(dt);
      if (n < 120) continue;
      // In the renderer this also refreshes each SkinnedMesh.bindMatrixInverse.
      root.updateMatrixWorld(true);
      samples.forEach((indices, i) => {
        const sole = indices.map(index =>
          boots.localToWorld(boots.getVertexPosition(index, new T.Vector3())));
        minY = Math.min(minY, ...sole.map(v => v.y));
        // Detect contact from the mesh independently of the driver's phase.
        if (sole.filter(v => v.y <= 0.015).length < 3) {
          anchors[i] = null;
          return;
        }
        const first = anchors[i] ??= { sole, n };
        if (n - first.n === 10) windows[i]++;
        sole.forEach((p, k) => {
          const start = first.sole[k];
          peak = Math.max(peak, Math.hypot(p.x - start.x, p.z - start.z));
        });
      });
    }
    console.log({ speed, windows, peak, minY });
    assert.ok(windows.every(n => n >= 2), "missing sustained boot contact");
    assert.ok(peak < 0.008, "sole moved more than 8 mm near the floor");
    assert.ok(minY > -0.002 && minY < 0.003, "check ankle to sole distance");
  }
  driver.dispose();
  boots.geometry.dispose();
});
