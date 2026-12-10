import assert from "node:assert/strict";
import test from "node:test";
import { clampRect, contains, findSpot, overlaps, tableRect } from "./layout.ts";

test("table footprint grows with seats and swaps on rotation", () => {
  assert.deepEqual(tableRect({ x: 1, y: 2, size: 2, rot: 0 }), { x: 1, y: 2, w: 2, h: 3 });
  assert.deepEqual(tableRect({ x: 1, y: 2, size: 8, rot: 0 }), { x: 1, y: 2, w: 5, h: 3 });
  assert.deepEqual(tableRect({ x: 1, y: 2, size: 8, rot: 90 }), { x: 1, y: 2, w: 3, h: 5 });
});

test("touching edges do not overlap; shared cells do", () => {
  assert.equal(overlaps({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 2, h: 2 }), false);
  assert.equal(overlaps({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 }), true);
  assert.equal(contains({ x: 0, y: 0, w: 4, h: 4 }, { x: 2, y: 2, w: 2, h: 2 }), true);
  assert.equal(contains({ x: 0, y: 0, w: 4, h: 4 }, { x: 3, y: 3, w: 2, h: 2 }), false);
});

test("clamp snaps to cells and moves a rect back inside the bounds", () => {
  const bounds = { x: 0, y: 0, w: 10, h: 10 };
  assert.deepEqual(clampRect({ x: 2.4, y: 3.6, w: 2, h: 2 }, bounds), { x: 2, y: 4, w: 2, h: 2 });
  assert.deepEqual(clampRect({ x: 9, y: -3, w: 3, h: 2 }, bounds), { x: 7, y: 0, w: 3, h: 2 });
});

test("findSpot keeps a gap from taken rects and returns null when full", () => {
  const bounds = { x: 0, y: 0, w: 6, h: 3 };
  assert.deepEqual(findSpot(2, 3, [], bounds), { x: 0, y: 0, w: 2, h: 3 });
  assert.deepEqual(findSpot(2, 3, [{ x: 0, y: 0, w: 2, h: 3 }], bounds), { x: 3, y: 0, w: 2, h: 3 });
  assert.equal(findSpot(2, 3, [{ x: 0, y: 0, w: 2, h: 3 }, { x: 3, y: 0, w: 2, h: 3 }], bounds), null);
});
