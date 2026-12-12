import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MAX_ASSET_BYTES, oversizedFiles } from "../../apps/public/asset-size.mjs";

test("oversizedFiles lists files over 25 MiB, largest first", () => {
  const dir = mkdtempSync(join(tmpdir(), "asset-size-"));
  try {
    const make = (path, bytes) => {
      writeFileSync(join(dir, path), "");
      truncateSync(join(dir, path), bytes);
    };
    mkdirSync(join(dir, "ead"));
    make("index.html", 10);
    make("ead/1.xml", MAX_ASSET_BYTES); // exactly the limit is accepted
    make("ead/2.xml", MAX_ASSET_BYTES + 1);
    make("big.json", MAX_ASSET_BYTES + 2);
    assert.deepEqual(oversizedFiles(dir).map((f) => f.path), ["big.json", "ead/2.xml"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
