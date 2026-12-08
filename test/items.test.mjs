import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNdjson, serializeNdjson, upsert, removeItem } from "../src/items.mjs";

const a = { id: "a", title: "A" };
const b = { id: "b", title: "B" };

test("ndjson round-trips one item per line", () => {
  const text = serializeNdjson([a, b]);
  assert.equal(text.split("\n").filter(Boolean).length, 2);
  assert.deepEqual(parseNdjson(text), [a, b]);
});

test("upsert replaces an item with the same id and appends a new one", () => {
  const changed = { id: "a", title: "A2" };
  assert.deepEqual(upsert([a, b], changed), [changed, b]);
  assert.deepEqual(upsert([a], b), [a, b]);
});

test("removeItem drops the item and refuses an unknown id", () => {
  assert.deepEqual(removeItem([a, b], "a"), [b]);
  assert.throws(() => removeItem([a], "missing"), /no item with id missing/);
});

test("a malformed line names its line number", () => {
  assert.throws(() => parseNdjson('{"id":"a"}\n{bad'), /line 2/);
});
