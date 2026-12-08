import { normalize } from "./normalize.mjs";

const MAX_VARIANTS_PER_PHRASE = 300;

export function synonymVariants(phrase, synonyms) {
  const out = new Set();
  const padded = " " + phrase + " ";
  for (const [key, alternatives] of Object.entries(synonyms)) {
    const term = " " + normalize(key) + " ";
    if (!padded.includes(term)) continue;
    for (const alternative of alternatives) {
      out.add(padded.replace(term, " " + normalize(alternative) + " ").trim());
    }
  }
  return out;
}

export function spellingVariants(phrase) {
  return [phrase, phrase.replace(/ /g, "-"), phrase.replace(/[ -]/g, "")];
}

export function formVariants(word) {
  const forms = new Set();
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) forms.add(word.slice(0, -1));
  if (word.length > 2) forms.add(word.endsWith("s") ? word : word + "s");
  if (word.length > 5 && word.endsWith("ing")) forms.add(word.slice(0, -3));
  if (word.length > 4 && word.endsWith("ed")) forms.add(word.slice(0, -2));
  forms.delete(word);
  return [...forms];
}

export function typoVariants(word) {
  if (word.length < 4) return [];
  const out = new Set();
  for (let i = 0; i < word.length - 1; i++) {
    out.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
  }
  if (word.length >= 6) {
    for (let i = 0; i < word.length; i++) out.add(word.slice(0, i) + word.slice(i + 1));
  }
  out.delete(word);
  return [...out];
}

export function variantsOf(phrase, synonyms) {
  const base = normalize(phrase);
  const words = base.split(" ").filter(Boolean);
  const out = new Set();
  for (const form of [base, ...synonymVariants(base, synonyms)]) {
    for (const variant of spellingVariants(form)) out.add(variant);
  }
  words.forEach((word, index) => {
    const replaceWith = (replacement) => words.map((w, j) => (j === index ? replacement : w)).join(" ");
    for (const replacement of [...typoVariants(word), ...formVariants(word)]) {
      out.add(replaceWith(replacement));
    }
  });
  return [...out].filter(Boolean).slice(0, MAX_VARIANTS_PER_PHRASE);
}
