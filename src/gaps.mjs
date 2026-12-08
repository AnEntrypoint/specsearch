import { normalize } from "./normalize.mjs";
import { CHECKLIST } from "./checklist.mjs";

export const MIN_SCENARIOS = 15;
export const MIN_WORDS = 10;
const QUESTION_START = /^(how|can|why|what|is|do|does|where|when|who|which|should|will)\b/;

export function gapsFor(item, document) {
  const scenarios = (item.scenarios ?? []).map(normalize);
  const wordCounts = scenarios.map((s) => s.split(" ").length);
  const checks = [
    [scenarios.length >= MIN_SCENARIOS, "fewer than " + MIN_SCENARIOS + " scenarios (" + scenarios.length + ")"],
    [scenarios.some((s) => QUESTION_START.test(s)), "no scenario written as a question"],
    [wordCounts.some((n) => n <= 2), "no one or two word keyword scenario"],
    [wordCounts.some((n) => n >= 6), "no long natural sentence scenario"],
    [(item.aliases ?? []).length > 0, "no aliases"],
    [(item.tags ?? []).length > 0, "no tags"],
    [document.words.length >= MIN_WORDS, "fewer than " + MIN_WORDS + " distinct base words (" + document.words.length + ")"]
  ];
  const gaps = checks.filter(([ok]) => !ok).map(([, gap]) => ({ id: item.id, gap }));
  if (gaps.length) gaps.push({ id: item.id, gap: "checklist not covered: " + CHECKLIST.length + " facets, see prep-plan" });
  return gaps;
}
