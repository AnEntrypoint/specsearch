import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { analyze, locations } from "../src/files.mjs";
import { loadSearch } from "../src/search.mjs";
import { createSearcher as referenceSearcher } from "./reference-search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { documents, synonyms } = await analyze(root);
const search = await loadSearch(readFileSync(locations(root).wasm));
const reference = referenceSearcher({ synonyms, items: documents });

const queries = [
  "how do I get my money back",
  "I forgot my password",
  "pw reset",
  "cancle my subscription",
  "refundd",
  "stop paying every month",
  "cancelling my subscriptions",
  "refunded",
  "subscription",
  "sign in problem"
];

test("the engine agrees with the FlexSearch reference on the top result", () => {
  for (const query of queries) {
    const engineTop = search(query, { limit: 3 })[0]?.id ?? null;
    const referenceTop = reference(query, { limit: 3 })[0]?.id ?? null;
    assert.equal(engineTop, referenceTop, query);
  }
});
