import test from "node:test";
import assert from "node:assert/strict";
import { along, joint } from "./stride.ts";
import { VIEWS, viewAt, zoomBy } from "./photo.ts";

test("walkers turn continuously and a replay can seek backwards", () => {
  const path = (t: number) => along(t, 2, 10, 2, true);
  assert.deepEqual([4, 5, 9, 10, 14, 1].map(path), [10, 8, 0, 2, 10, 4]);
  assert.equal(along(99, 0, 1, 0, false), 0);
  assert.equal(along(40, 6, 220, 7, false), 27);
});

test("knees bend forward and elbows bend back without stretching a link", () => {
  for (const sign of [1, -1]) {
    const out = joint(0.9, 0, 0.1, 0.12, 0.45, sign, { y: 0, f: 0 });
    assert.ok((out.f - 0.06) * sign > 0);
    assert.ok(Math.abs(Math.hypot(out.y - 0.9, out.f) - 0.45) < 1e-9);
    assert.ok(Math.abs(Math.hypot(out.y - 0.1, out.f - 0.12) - 0.45) < 1e-9);
  }
});

test("coincident and unreachable joints stay finite", () => {
  for (const h of [0, 3]) {
    const v = joint(h, 0, 0, 0, 0.42, 1, { y: 0, f: 0 });
    assert.deepEqual(v, { y: h / 2, f: 0 });
  }
});

test("camera views wrap, reset pan and discard old capture requests", () => {
  assert.equal(viewAt(-1).index, VIEWS.length - 1);
  const start = viewAt(0);
  start.yaw = 3;
  start.capture = () => {};
  assert.deepEqual(viewAt(VIEWS.length), { index: 0, yaw: 0, pitch: 0, zoom: 1, capture: null });
  assert.equal(zoomBy(1, 100), 3);
  assert.equal(zoomBy(1, 0.01), 0.77);
  assert.equal(zoomBy(1.2, 1 / 1.2), 1);
});
