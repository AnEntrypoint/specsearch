import { test } from "node:test";
import assert from "node:assert/strict";
import { lemmaCandidates, lemmaTerms } from "../src/lemma.mjs";

test("inflected verbs reduce to their base form", () => {
  assert.ok(lemmaCandidates("cancelling").includes("cancel"));
  assert.ok(lemmaCandidates("cancelled").includes("cancel"));
  assert.ok(lemmaCandidates("refunded").includes("refund"));
  assert.ok(lemmaCandidates("charging").includes("charge"));
  assert.ok(lemmaCandidates("tried").includes("try"));
});

test("irregular verbs reduce to their base form", () => {
  assert.ok(lemmaCandidates("paid").includes("pay"));
  assert.ok(lemmaCandidates("sent").includes("send"));
});

test("plural nouns reduce to their singular form", () => {
  assert.ok(lemmaCandidates("subscriptions").includes("subscription"));
  assert.ok(lemmaCandidates("refunds").includes("refund"));
});

test("lemma terms include the base forms of every phrase", () => {
  const terms = lemmaTerms(["I was charged twice and want a refund"]);
  assert.ok(terms.includes("charge"));
  assert.ok(terms.includes("refund"));
});
