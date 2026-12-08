#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { prepwork, loadDocuments } from "../src/corpus.mjs";
import { createSearcher } from "../src/search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [command, ...rest] = process.argv.slice(2);

function parseSearchArgs(args) {
  const json = args.includes("--json");
  const limitAt = args.indexOf("--limit");
  const limit = limitAt >= 0 ? Number(args[limitAt + 1]) : 10;
  const words = args.filter((arg, i) => arg !== "--json" && arg !== "--limit" && (limitAt < 0 || i !== limitAt + 1));
  return { json, limit, query: words.join(" ") };
}

async function main() {
  if (command === "prepwork") {
    const documents = await prepwork(root);
    const variants = documents.reduce((n, d) => n + d.queries.length, 0);
    console.log("prepared " + documents.length + " items with " + variants + " query variants");
    return;
  }
  if (command === "search") {
    const { json, limit, query } = parseSearchArgs(rest);
    const results = createSearcher(await loadDocuments(root))(query, { limit });
    if (json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(results.length ? results.map((r) => r.id + "  " + r.title + "  (" + r.score + ")").join("\n") : "no matches");
    }
    return;
  }
  console.error("usage: specsearch prepwork | specsearch search <query> [--limit n] [--json]");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
