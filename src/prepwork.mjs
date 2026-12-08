import { expandItem } from "./expand.mjs";
import { gapsFor } from "./gaps.mjs";

export function buildDocuments(sources) {
  const seen = new Set();
  const documents = [];
  const gaps = [];
  for (const item of sources) {
    if (seen.has(item.id)) throw new Error("duplicate item id " + item.id);
    seen.add(item.id);
    const document = expandItem(item);
    documents.push(document);
    gaps.push(...gapsFor(item, document));
  }
  return { documents, gaps };
}
