import { normalize } from "./normalize.mjs";
import { lemmaTerms } from "./lemma.mjs";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const LIST_FIELDS = ["aliases", "tags", "scenarios"];

export function validateItem(item) {
  const errors = [];
  if (typeof item.id !== "string" || !ID_PATTERN.test(item.id)) errors.push("id must be a lowercase slug");
  if (typeof item.title !== "string" || !item.title.trim()) errors.push("title is required");
  if (typeof item.summary !== "string") errors.push("summary must be a string");
  for (const field of LIST_FIELDS) {
    const value = item[field];
    if (value !== undefined && (!Array.isArray(value) || value.some((v) => typeof v !== "string"))) {
      errors.push(field + " must be an array of strings");
    }
  }
  return errors;
}

export function expandItem(item) {
  const errors = validateItem(item);
  if (errors.length) throw new Error((item.id ?? "unknown item") + ": " + errors.join("; "));
  const aliases = item.aliases ?? [];
  const scenarios = item.scenarios ?? [];
  const tags = item.tags ?? [];
  return {
    id: item.id,
    title: item.title.trim(),
    summary: item.summary.trim(),
    path: item.path ?? null,
    aliases: aliases.map(normalize),
    tags: tags.map(normalize),
    scenarios: scenarios.map(normalize),
    words: lemmaTerms([item.title, ...aliases, ...scenarios, ...tags])
  };
}
