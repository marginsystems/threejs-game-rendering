import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inspectGLB } from "../example/glb-animation-checker/inspect.js";

function glb(fields = {}, payload = Buffer.alloc(0)) {
  const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, ...fields }));
  const paddedSize = Math.ceil(json.length / 4) * 4;
  const bytes = Buffer.alloc(20 + paddedSize + payload.length, 0x20);
  bytes.write("glTF");
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(paddedSize, 12);
  bytes.write("JSON", 16);
  json.copy(bytes, 20);
  payload.copy(bytes, 20 + paddedSize);
  return bytes;
}
const inspect = bytes => inspectGLB(new Blob([bytes]));
const sample = async name => inspect(await readFile(new URL(`../example/motion/assets/${name}.glb`, import.meta.url)));

test("the bundled character and walk are a rig and a separate animation", async () => {
  assert.deepEqual(await sample("man"), {
    meshCount: 3, skinCount: 1, jointCount: 65, skinnedMeshCount: 3, clips: [],
  });
  assert.deepEqual(await sample("Walk_Loop"), {
    meshCount: 0, skinCount: 0, jointCount: 0, skinnedMeshCount: 0,
    clips: [{ name: "Walk_Loop", channels: 52, duration: 1.3333333730697632 }],
  });
});

test("counts skinned instances and distinct joints across skins", async () => {
  const result = await inspect(glb({
    meshes: [{}], skins: [{ joints: [0, 1] }, { joints: [1, 2] }],
    nodes: [{}, {}, {}, { mesh: 0 }, { mesh: 0, skin: 0 }, { mesh: 0, skin: 1 }],
  }));
  assert.deepEqual(result, {
    meshCount: 1, skinCount: 2, jointCount: 3, skinnedMeshCount: 2, clips: [],
  });
});

test("duration spans only referenced tracks and requires bounds for every track", async () => {
  const time = (start, end) => ({ type: "SCALAR", min: [start], max: [end] });
  const fields = {
    nodes: [{}],
    accessors: [time(3, 4), time(2, 5), time(0, 60), { type: "VEC3" }],
    animations: [{
      samplers: [0, 1, 2].map(input => ({ input, output: 3 })),
      channels: ["translation", "scale"].map((path, sampler) => ({ sampler, target: { node: 0, path } })),
    }],
  };
  assert.deepEqual((await inspect(glb(fields))).clips, [{ name: "", channels: 2, duration: 5 }]);
  for (const invalid of [{ type: "SCALAR" }, time(8, 2), time(-1, 2), time("2", 3)]) {
    fields.accessors[1] = invalid;
    assert.equal((await inspect(glb(fields))).clips[0].duration, null);
  }
});

test("reads only headers and metadata, even with embedded or linked resources", async () => {
  const bin = Buffer.alloc(8 + 65536);
  bin.writeUInt32LE(65536);
  bin.write("BIN", 4);
  const bytes = glb({ images: [{ uri: "https://example.invalid/private.png" }] }, bin);
  const jsonEnd = bytes.length - bin.length;
  const file = new Blob([bytes]);
  const reads = [];
  await inspectGLB({
    size: file.size,
    slice(start, end) {
      reads.push([start, end]);
      return file.slice(start, end);
    },
  });
  assert.deepEqual(reads.sort(([a], [b]) => a - b), [[0, 20], [20, jsonEnd], [jsonEnd, jsonEnd + 8]]);
});

test("rejects incomplete headers, corrupt chunks and excessive metadata", async () => {
  await assert.rejects(inspect(glb().subarray(0, 15)), /ends before/);
  await assert.rejects(inspect(glb().subarray(0, 30)), /file size/);
  for (const [offset, value] of [[0, 0], [4, 1], [12, 3], [12, 4096], [16, 0]]) {
    const bytes = glb();
    bytes.writeUInt32LE(value, offset);
    await assert.rejects(inspect(bytes));
  }
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(1024);
  await assert.rejects(inspect(glb({}, bin)), /chunk length/);
  const oversized = glb();
  oversized.writeUInt32LE(9 * 1024 * 1024, 12);
  await assert.rejects(inspect(oversized), /8 MiB/);
});

test("rejects broken references and malformed JSON without echoing file contents", async () => {
  for (const fields of [
    { asset: { version: "1.0" } }, { nodes: [null] }, { skins: [{ joints: [1] }] },
    { meshes: [{}], nodes: [{ mesh: 0, skin: 0 }] }, { animations: [{}] },
    { animations: [{ channels: [{ sampler: 2 }], samplers: [{}] }] },
  ]) await assert.rejects(inspect(glb(fields)));
  const bytes = glb();
  bytes.write("private text", 20);
  await assert.rejects(inspect(bytes), { message: "The GLB metadata is not valid UTF-8 JSON." });
  bytes[20] = 0xff;
  await assert.rejects(inspect(bytes), { message: "The GLB metadata is not valid UTF-8 JSON." });
});
