import { Document } from "../vendor/flexsearch/flexsearch.bundle.module.min.mjs";
import { normalize } from "./normalize.mjs";
import { lemmaCandidates } from "./lemma.mjs";
import { STOPWORDS } from "./stopwords.mjs";
import { synonymVariants, typoVariants } from "./variants.mjs";

export const WEIGHTS = { title: 4, aliases: 3, scenarios: 3, words: 2.5, tags: 1.5, summary: 1 };
const FIELDS = Object.keys(WEIGHTS);
const FUZZY_CAP = 40;

function newIndex() {
  return new Document({
    tokenize: "forward",
    resolution: 9,
    document: { id: "id", index: [...FIELDS] }
  });
}

export function buildIndex(documents) {
  const index = newIndex();
  for (const doc of documents) {
    index.add({
      id: doc.id,
      title: doc.title,
      aliases: doc.aliases.join(" | "),
      scenarios: doc.scenarios.join(" | "),
      words: doc.words.join(" "),
      tags: doc.tags.join(" "),
      summary: doc.summary
    });
  }
  return index;
}

export function exportIndex(documents) {
  const exported = {};
  buildIndex(documents).export((key, data) => {
    exported[key] = data;
  });
  return exported;
}

export function importIndex(exported) {
  const index = newIndex();
  for (const [key, data] of Object.entries(exported)) index.import(key, data);
  return index;
}

export function queryTerms(query) {
  const words = normalize(query).split(" ").filter(Boolean);
  const content = words.filter((word) => !STOPWORDS.has(word));
  return content.length ? content : words;
}

export function queryAlternatives(query, synonyms) {
  const base = normalize(query);
  if (!base) return [];
  return [...new Set([base, ...synonymVariants(base, synonyms)])];
}

export function createSearcher(bundle) {
  const documents = bundle.items;
  const synonyms = bundle.synonyms ?? {};
  const byId = new Map(documents.map((d) => [d.id, d]));
  const index = bundle.flex ? importIndex(bundle.flex) : buildIndex(documents);

  function collect(form, scores, seen) {
    let hits = 0;
    for (const { field, result } of index.search(form, { index: FIELDS, limit: 1000, enrich: false })) {
      for (const id of result) {
        const key = field + "\u0000" + id;
        if (seen.has(key)) continue;
        seen.add(key);
        hits++;
        const hit = scores.get(id) ?? { score: 0, matched: new Set() };
        hit.score += WEIGHTS[field] ?? 0;
        hit.matched.add(field);
        scores.set(id, hit);
      }
    }
    return hits;
  }

  function matchTerm(term, scores) {
    const seen = new Set();
    let hits = 0;
    for (const form of lemmaCandidates(term)) hits += collect(form, scores, seen);
    if (hits === 0) {
      for (const typo of typoVariants(term).slice(0, FUZZY_CAP)) {
        for (const form of lemmaCandidates(typo)) collect(form, scores, seen);
      }
    }
  }

  return function search(query, { limit = 10 } = {}) {
    const scores = new Map();
    for (const alternative of queryAlternatives(query ?? "", synonyms)) {
      for (const term of queryTerms(alternative)) matchTerm(term, scores);
    }
    return [...scores.entries()]
      .map(([id, hit]) => {
        const doc = byId.get(id);
        return { id, title: doc.title, summary: doc.summary, path: doc.path, score: hit.score, matched: [...hit.matched] };
      })
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);
  };
}
