import { Document } from "flexsearch";
import { normalize } from "./normalize.mjs";

export const WEIGHTS = { title: 4, aliases: 3, scenarios: 3, queries: 2, tags: 1.5, summary: 1 };
const FIELDS = Object.keys(WEIGHTS);
const STOPWORDS = new Set([
  "a", "an", "and", "the", "of", "to", "in", "on", "at", "by", "for", "with", "or", "if", "so",
  "is", "it", "be", "me", "my", "i", "do", "does", "how", "what", "why", "can", "this", "that"
]);

export function buildIndex(documents) {
  const index = new Document({
    tokenize: "forward",
    resolution: 9,
    document: { id: "id", index: FIELDS }
  });
  for (const doc of documents) {
    index.add({
      id: doc.id,
      title: doc.title,
      aliases: doc.aliases.join(" | "),
      scenarios: doc.scenarios.join(" | "),
      queries: doc.queries.join(" | "),
      tags: doc.tags.join(" "),
      summary: doc.summary
    });
  }
  return index;
}

export function queryTerms(query) {
  const words = normalize(query).split(" ").filter(Boolean);
  const content = words.filter((word) => !STOPWORDS.has(word));
  return content.length ? content : words;
}

export function createSearcher(documents) {
  const byId = new Map(documents.map((d) => [d.id, d]));
  const index = buildIndex(documents);
  return function search(query, { limit = 10 } = {}) {
    const terms = queryTerms(query ?? "");
    if (!terms.length) return [];
    const scores = new Map();
    for (const term of terms) {
      const seen = new Set();
      for (const { field, result } of index.search(term, { index: FIELDS, limit: 1000, enrich: false })) {
        for (const id of result) {
          const key = field + "\u0000" + id;
          if (seen.has(key)) continue;
          seen.add(key);
          const hit = scores.get(id) ?? { score: 0, matched: new Set() };
          hit.score += WEIGHTS[field] ?? 0;
          hit.matched.add(field);
          scores.set(id, hit);
        }
      }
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
