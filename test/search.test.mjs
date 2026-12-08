import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { analyze } from "../src/files.mjs";
import { buildDocuments } from "../src/prepwork.mjs";
import { createSearcher, exportIndex } from "../src/search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { documents, gaps, synonyms } = await analyze(root);
const search = createSearcher({ synonyms, items: documents });
const topIds = (query) => search(query, { limit: 3 }).map((r) => r.id);

test("every item carries its base words and no stored phrase variants", () => {
  for (const doc of documents) {
    assert.ok(doc.words.length >= 10, doc.id);
    assert.equal("queries" in doc, false, doc.id);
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

test("the prebuilt index gives the same results as a fresh build", () => {
  const prebuilt = createSearcher({ synonyms, items: documents, flex: exportIndex(documents) });
  for (const query of ["how do I get my money back", "pw reset", "cancle my subscription", "stop paying every month", "refunded", "subscription"]) {
    assert.deepEqual(prebuilt(query, { limit: 10 }).map((r) => r.id), search(query, { limit: 10 }).map((r) => r.id), query);
  }
});

test("an unrelated query returns nothing", () => {
  assert.deepEqual(search("zzqqxx"), []);
});

test("an empty query returns nothing", () => {
  assert.deepEqual(search("   "), []);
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

test("the browser build is vendored, not installed", () => {
  assert.ok(existsSync(join(root, "vendor/flexsearch/flexsearch.bundle.module.min.mjs")));
  assert.equal(existsSync(join(root, "node_modules")), false);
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
