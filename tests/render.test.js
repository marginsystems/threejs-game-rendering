import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { createProbes, lightActors, wetGround } from "../src/index.js";

const grid = JSON.parse(readFileSync("example/grid.json"));
const data = readFileSync("example/crossing.bin");
function compile(material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
}
test("crossing volumes preserve channel boundaries and dimensions", () => {
  const field = createProbes(data, grid);
  const { streetDirection: a, streetColor: b } = field.uniforms;
  for (const { value: t } of [a, b]) {
    assert.deepEqual(
      [t.image.width, t.image.height, t.image.depth],
      grid.counts,
    );
    assert.equal(t.minFilter, T.LinearFilter);
  }
  assert.deepEqual(
    Buffer.from(a.value.image.data),
    data.subarray(0, data.length / 2),
  );
  assert.deepEqual(
    Buffer.from(b.value.image.data),
    data.subarray(data.length / 2),
  );
  assert.throws(() => createProbes(data.subarray(8), grid));
  assert.throws(() => createProbes(data, { ...grid, spacing: [1, 0, 1] }));
  field.dispose();
});
test("probe hook composes with existing material logic and restores it", () => {
  const actor = new T.Group();
  const mat = new T.MeshStandardMaterial();
  const field = createProbes(data, grid);
  const previous = (mat.onBeforeCompile = (s) =>
    (s.uniforms.original = { value: true }));
  actor.add(new T.Mesh(new T.BoxGeometry(), [mat, mat]));
  const restore = lightActors(actor, field);
  const shader = compile(mat);
  assert.equal(shader.uniforms.original.value, true);
  assert.equal(shader.uniforms.streetDirection, field.uniforms.streetDirection);
  assert.deepEqual(shader.uniforms.gridOrigin.value.toArray(), grid.origin);
  assert.equal(shader.fragmentShader.split("vec3 worldPoint =").length, 2);
  restore();
  assert.equal(mat.onBeforeCompile, previous);
});
test("paired splashes expire and track target size", () => {
  const reflection = new T.WebGLRenderTarget(100, 80);
  const args = {
    reflection,
    material: new T.MeshStandardMaterial(),
    light: new T.Texture(),
    grid,
    pools: [[0, 0, 1, 1]],
  };
  const surface = wetGround(args);
  const shader = compile(surface.material);
  const { activeWaves, rings, res } = shader.uniforms;
  assert.equal(surface.wet(0, 0), true);
  assert.equal(surface.wet(2, 0), false);
  surface.splash(0, 0, 1);
  surface.update(0.5);
  assert.equal(activeWaves.value, 0);
  surface.update(1);
  assert.equal(activeWaves.value, 2);
  assert.equal(rings.value[0].x, -rings.value[1].x);
  for (let i = 0; i < 20; i++) surface.splash(0.1, 0.1, 1.1, true);
  reflection.setSize(200, 160);
  surface.update(1.2);
  assert.equal(activeWaves.value, 20);
  assert.deepEqual(res.value.toArray(), [200, 160]);
  surface.update(3);
  assert.equal(activeWaves.value, 0);
  assert.throws(() => wetGround({ ...args, pools: [] }));
});

test("live lights bypass baked visibility except in the original crossing grade", () => {
  const actor = new T.Mesh(
    new T.SphereGeometry(),
    new T.MeshStandardMaterial(),
  );
  const field = createProbes(new Uint8Array(data.length), grid);
  const options = {
    reflection: new T.WebGLRenderTarget(2, 2),
    material: actor.material,
    light: new T.Texture(),
    grid,
    pools: [[0, 0, 1, 1]],
  };
  for (const crossingGrade of [false, true]) {
    const restore = lightActors(actor, field, { crossingGrade });
    const frag = compile(actor.material).fragmentShader;
    assert.equal(
      frag.includes("reflectedLight.directDiffuse *="),
      crossingGrade,
    );
    assert.equal(
      frag.includes("reflectedLight.directSpecular *="),
      crossingGrade,
    );
    restore();
    const road = compile(
      wetGround({ ...options, crossingGrade }).material,
    ).fragmentShader;
    assert.equal(road.includes("baked*1.11"), crossingGrade);
    assert.equal(
      road.includes("material.diffuseColor * baked"),
      !crossingGrade,
    );
  }
});
