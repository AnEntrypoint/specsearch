import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { analyze, locations } from "../src/files.mjs";
import { buildDocuments } from "../src/prepwork.mjs";
import { buildBlob } from "../src/blob.mjs";
import { loadSearch } from "../src/search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { documents, gaps, sources, synonyms } = await analyze(root);
const wasm = readFileSync(locations(root).wasm);
const search = await loadSearch(wasm, buildBlob(documents, synonyms));
const topIds = (query) => search(query, { limit: 3 }).map((r) => r.id);

test("every item carries its base words and no stored phrase variants", () => {
  for (const doc of documents) {
    assert.ok(doc.words.length >= 10, doc.id);
    assert.equal("queries" in doc, false, doc.id);
  }
});

test("every item is findable by its own title", () => {
  for (const source of sources) {
    assert.ok(topIds(source.title).includes(source.id), source.id);
  }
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

test("a single-letter-off misspelling finds the item", () => {
  assert.equal(topIds("refundd")[0], "refund-policy");
});

test("a goal phrased without the product term finds the item", () => {
  assert.equal(topIds("stop paying every month")[0], "cancel-subscription");
});

test("inflected words find the item by their base form", () => {
  assert.equal(topIds("cancelling my subscriptions")[0], "cancel-subscription");
  assert.equal(topIds("refunded")[0], "refund-policy");
});

test("a word query matches any item that contains the word", () => {
  assert.ok(topIds("subscription").includes("cancel-subscription"));
});

test("an unrelated query returns nothing", () => {
  assert.deepEqual(search("zzqqxx"), []);
});

test("an empty query returns nothing", () => {
  assert.deepEqual(search("   "), []);
});

test("results carry title, summary, path and score", () => {
  const [hit] = search("refund", { limit: 1 });
  assert.equal(hit.id, "refund-policy");
  assert.equal(hit.title, "Refund policy");
  assert.equal(hit.path, "docs/billing/refund-policy");
  assert.ok(hit.score > 0);
});

test("sample items report the gaps they still have", () => {
  assert.ok(gaps.some((g) => g.id === "reset-password" && g.gap.startsWith("fewer than 15 scenarios")));
});

test("a fully described item reports no gaps", () => {
  const scenarios = [
    "how do I rotate my api key",
    "can I make a new key",
    "why was my key revoked",
    "what happens to old keys",
    "rotate key",
    "new key",
    "revoke key",
    "key expired",
    "api credential rotation",
    "replace compromised key",
    "I think my key leaked and I need to change it right now",
    "where do I find the key list",
    "reissue token",
    "key rollover schedule",
    "change secret for integration"
  ];
  const item = { id: "rotate-api-key", title: "Rotate an API key", summary: "Issue a replacement key.", aliases: ["api key rotation"], tags: ["security"], scenarios };
  assert.deepEqual(buildDocuments([item]).gaps, []);
});

test("the same wasm loads a different database without rebuilding", async () => {
  const subset = buildDocuments(sources.filter((s) => s.id === "refund-policy"));
  const other = await loadSearch(wasm, buildBlob(subset.documents, synonyms));
  assert.deepEqual(other("subscription"), []);
  assert.equal(other("refund")[0].id, "refund-policy");
  assert.equal(search("subscription")[0].id, "cancel-subscription");
});

test("the wasm loads with no runtime install", () => {
  assert.equal(existsSync(join(root, "node_modules")), false);
});

test("a rejected database is an error", async () => {
  await assert.rejects(loadSearch(wasm, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])), /rejected/);
});

test("no source file imports a bare package", () => {
  for (const dir of ["src", "bin", "web"]) {
    for (const file of readdirSync(join(root, dir))) {
      const text = readFileSync(join(root, dir, file), "utf8");
      for (const [, specifier] of text.matchAll(/(?:from|import) "([^"]+)"/g)) {
        assert.ok(specifier.startsWith(".") || specifier.startsWith("node:"), dir + "/" + file + " imports " + specifier);
      }
    }
  }
});
