// Adapted from The Lost Storm (MIT), 44ccbdc8c. See motion/LICENSE.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AnimationClip,
  AnimationMixer,
  Group,
  NumberKeyframeTrack,
} from "three";
import {
  hitCompression,
  impactScale,
  motionBlend,
} from "@marginsystems/threejs-game-rendering/motion";
function pose(mixer, name, start, end = start) {
  return mixer.clipAction(
    new AnimationClip(name, 1, [
      new NumberKeyframeTrack(".position[x]", [0, 1], [start, end]),
    ]),
  );
}
function near(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-7, String(value));
}
void test("an interrupt keeps the whole outgoing pose and releases every obsolete action", () => {
  const root = new Group();
  const mixer = new AnimationMixer(root);
  const stride = pose(mixer, "stride", 2).play();
  const cast = pose(mixer, "cast", 4);
  const death = pose(mixer, "death", 7);
  const mix = motionBlend(stride);
  mix.enter(cast, 0.1, true);
  cast.reset().play();
  mix.advance(0.05);
  mixer.update(0.05);
  near(root.position.x, 3);
  mix.enter(death, 0.08, true);
  death.reset().play();
  mixer.update(0);
  near(root.position.x, 3);
  mix.advance(0.04);
  mixer.update(0.04);
  near(root.position.x, 5);
  mix.advance(0.04);
  mixer.update(0.04);
  near(root.position.x, 7);
  assert.equal(stride.isScheduled(), false);
  assert.equal(cast.isScheduled(), false);
});
void test("a repeated swing begins at frame zero without snapping back to the first key", () => {
  const root = new Group();
  const mixer = new AnimationMixer(root);
  const swing = pose(mixer, "swing", 0, 1).play();
  const mix = motionBlend(swing);
  for (let index = 0; index < 10; index += 1) {
    mixer.update(0.35);
    const previous = root.position.x;
    mix.enter(swing, 0.1, true);
    swing.reset().play();
    mixer.update(0);
    near(root.position.x, previous);
    mix.advance(0.1);
    mixer.update(0.1);
    near(root.position.x, 0.1);
  }
  assert.equal(mixer.stats.actions.total, 2);
});
void test("anticipation builds speed into the same contact sample across uneven frames", () => {
  for (const frames of [[1], [0.1, 0.4, 0.5], [0.25, 0.75]]) {
    let left = 1;
    let reached = 0;
    for (const dt of frames) {
      reached += dt * impactScale(left, 1, dt);
      left -= dt;
      if (left > 0) assert.ok(reached < 1 - left);
    }
    near(reached, 1);
  }
});
void test("hit compression rebounds gently then settles to the original proportions", () => {
  assert.ok(hitCompression(0) > 0);
  assert.ok(hitCompression(0.11) < 0);
  assert.equal(hitCompression(0.3), 0);
});
