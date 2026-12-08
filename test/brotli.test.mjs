import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { unbrotli } from "../src/compress.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("the wasm build has a brotli copy that decodes to the same bytes", () => {
  const wasm = readFileSync(join(root, "wasm", "specsearch.wasm"));
  const compressed = readFileSync(join(root, "wasm", "specsearch.wasm.br"));
  assert.ok(unbrotli(compressed).equals(wasm));
  assert.ok(compressed.length < wasm.length);
});
