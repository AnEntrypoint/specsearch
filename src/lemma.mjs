import { normalize } from "./normalize.mjs";

const IRREGULAR = {
  went: "go", gone: "go", got: "get", gotten: "get", paid: "pay", paying: "pay",
  sent: "send", lost: "lose", bought: "buy", made: "make", took: "take", taken: "take",
  ran: "run", wrote: "write", written: "write", brought: "bring", found: "find",
  held: "hold", kept: "keep", left: "leave", chose: "choose", chosen: "choose",
  began: "begin", begun: "begin"
};
const KEEP_DOUBLE = new Set(["ll", "ss", "zz", "ff"]);

function undouble(stem) {
  if (stem.length > 2 && stem.at(-1) === stem.at(-2) && !KEEP_DOUBLE.has(stem.slice(-2))) {
    return stem.slice(0, -1);
  }
  return null;
}

export function lemmaCandidates(word) {
  const out = new Set([word]);
  const add = (s) => {
    if (s && s.length >= 3) out.add(s);
  };
  add(IRREGULAR[word]);
  if (word.length > 5 && word.endsWith("ing")) {
    const stem = word.slice(0, -3);
    add(stem);
    add(stem + "e");
    add(undouble(stem));
    if (stem.endsWith("ll")) add(stem.slice(0, -1));
  } else if (word.length > 4 && word.endsWith("ied")) {
    add(word.slice(0, -3) + "y");
  } else if (word.length > 4 && word.endsWith("ed")) {
    const stem = word.slice(0, -2);
    add(stem);
    add(stem + "e");
    add(undouble(stem));
    if (stem.endsWith("ll")) add(stem.slice(0, -1));
  } else if (word.length > 4 && word.endsWith("ies")) {
    add(word.slice(0, -3) + "y");
  } else if (word.length > 4 && word.endsWith("es")) {
    add(word.slice(0, -2));
    add(word.slice(0, -1));
  } else if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    add(word.slice(0, -1));
  }
  return [...out];
}

export function lemmaTerms(phrases) {
  const out = new Set();
  for (const phrase of phrases) {
    for (const word of normalize(phrase).split(" ").filter(Boolean)) {
      for (const candidate of lemmaCandidates(word)) out.add(candidate);
    }
  }
  return [...out];
}
