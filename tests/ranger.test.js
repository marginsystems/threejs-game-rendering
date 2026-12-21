import * as T from "three";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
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
  strideContact,
} from "@marginsystems/threejs-game-rendering/motion";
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
