import test from "node:test";
import assert from "node:assert/strict";
import { cloudFallback } from "./highClouds.ts";

test("cloud field works without a GPU, varies in density and is shared between lighting changes", () => {
  const tile = cloudFallback();
  assert.equal(tile.length, 256 * 256 * 4);
  assert.equal(tile, cloudFallback());
  let clear = 0;
  let overcast = 0;
  for (let i = 0; i < tile.length; i += 4) {
    if (tile[i]! < 0.42 * 255) clear++;
    if (tile[i]! > 0.66 * 255) overcast++;
    assert.equal(tile[i + 3], 255);
  }
  assert.ok(clear > 1000 && overcast > 1000);
});
