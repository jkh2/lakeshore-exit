import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { BEACH, COAST, HARBOR, OPEN_GROUND, inLake } from "./geography.ts";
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
