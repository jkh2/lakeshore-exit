import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import {
  BEACH,
  COAST,
  HARBOR,
  OPEN_GROUND,
  inLake,
  dunesAt,
  onSand,
  shoreAt,
} from "./geography.ts";
import { Solids } from "./solids.ts";

test("lake sections run north to south and landings stay on dry ground", () => {
  for (const profile of [COAST, HARBOR]) {
    for (let i = 1; i < profile.length; i++) assert.ok(profile[i]![0] > profile[i - 1]![0]);
  }
  for (const region of [BEACH, ...OPEN_GROUND]) {
    for (let z = region.z0; z <= region.z1; z += 5) {
      assert.equal(inLake(region.x1, z), false, `shore at ${region.x1},${z}`);
    }
  }
  assert.ok(inLake(-250, 0));
  assert.ok(inLake(155, 0));
  assert.ok(!inLake(70, 0));
});

test("standing and landing on the join between Willis Tower tubes", () => {
  const solids = new Solids();
  const x = -2322.965,
    z = -1676.855;
  for (const side of [-1, 1]) {
    const center = x + side * 11.45;
    const half = Math.fround(22.9) / 2;
    solids.add({
      x0: center - half,
      x1: center + half,
      z0: z - half,
      z1: z + half,
      y0: 0,
      y1: 442,
    });
  }
  assert.equal(solids.top(x, z)?.y1, 442);
  assert.equal(solids.contact(new Vector3(x, 443, z), new Vector3(x, 441, z), 0.35)?.top, true);
  assert.equal(solids.top(x + 23, z), null);
});

test("the target stays inside the cove and the wet edge follows the lake", () => {
  for (let z = -135; z <= 135; z += 0.5) {
    const edge = shoreAt(z);
    assert.equal(onSand(edge + 0.01, z), false);
    assert.equal(inLake(edge + 0.01, z), true);
    assert.equal(inLake(edge - 0.01, z), false);
    assert.equal(onSand(edge - 0.01, z), edge - 0.01 >= dunesAt(z));
    assert.equal(onSand(dunesAt(z) - 0.05, z), false);
  }
  for (let ang = 0; ang < Math.PI * 2; ang += 0.02) {
    assert.ok(onSand(70 + 33 * Math.sin(ang), 33 * Math.cos(ang)));
  }
  for (let z = BEACH.z0; z <= BEACH.z1; z++) {
    assert.ok(onSand(BEACH.x0, z) && onSand(BEACH.x1, z));
  }
});
