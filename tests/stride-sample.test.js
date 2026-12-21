// Adapted from The Lost Storm (MIT), 44ccbdc8c. See motion/LICENSE.
import assert from "node:assert/strict";
import { test } from "node:test";
import { strideSample } from "@marginsystems/threejs-game-rendering/motion";
function pose(x) {
  return {
    pos: {
      x,
      z: 0,
    },
    facing: 0,
    motion: "stride",
    gait: 2,
    knockTime: 0,
    busy: false,
    held: false,
    beat: null,
    deadTime: 0,
  };
}
void test("stride sampling carries motion through duplicate ticks and follows distance across uneven steps", () => {
  const sample = strideSample();
  sample(pose(0), 0, true);
  let x = 0;
  for (const tick of [0.03, 0.03, 0.07, 0.07, 0.11]) {
    const frame = sample(pose(tick), 1 / 60, true);
    assert.ok(frame.pos.x > x && frame.pos.x < tick);
    assert.ok(Math.abs(frame.gait / 60 - (frame.pos.x - x)) < 1e-8);
    x = frame.pos.x;
  }
  assert.equal(sample(pose(5), 1 / 60, true).pos.x, 5);
  assert.equal(sample(pose(5.2), 1 / 60, false).pos.x, 5.2);
});
