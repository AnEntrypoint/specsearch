import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { brotli, unbrotli } from "../src/compress.mjs";
import { prepwork, locations } from "../src/files.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("brotli round-trips the index exactly", () => {
  const text = JSON.stringify([{ id: "a", queries: ["one two", "three"] }]);
  assert.equal(unbrotli(brotli(text)), text);
});

test("prepwork writes a brotli copy that decodes to the plain index", async () => {
  const { sizes } = await prepwork(root);
  const where = locations(root);
  assert.ok(existsSync(where.compressed));
  const plain = readFileSync(where.documents, "utf8");
  assert.equal(unbrotli(readFileSync(where.compressed)), plain.trimEnd());
  assert.ok(sizes.brotli < sizes.json, "brotli copy should be smaller than the plain index");
  assert.equal(statSync(where.compressed).size, sizes.brotli);
});
