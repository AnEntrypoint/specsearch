import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { prepwork } from "../src/corpus.mjs";
import { createSearcher } from "../src/search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const documents = await prepwork(root);
const search = createSearcher(documents);
const topIds = (query) => search(query, { limit: 3 }).map((r) => r.id);

test("every item expands into many query variants", () => {
  for (const doc of documents) assert.ok(doc.queries.length > 10, doc.id);
});

test("a natural question finds the item", () => {
  assert.equal(topIds("how do I get my money back")[0], "refund-policy");
});

test("a felt problem finds the item", () => {
  assert.equal(topIds("I forgot my password")[0], "reset-password");
});

test("a synonym abbreviation finds the item", () => {
  assert.equal(topIds("pw reset")[0], "reset-password");
});

test("a misspelling finds the item", () => {
  assert.equal(topIds("cancle my subscription")[0], "cancel-subscription");
});

test("a goal phrased without the product term finds the item", () => {
  assert.equal(topIds("stop paying every month")[0], "cancel-subscription");
});

test("an unrelated query returns nothing", () => {
  assert.deepEqual(search("zzqqxx"), []);
});

test("an empty query returns nothing", () => {
  assert.deepEqual(search("   "), []);
});
