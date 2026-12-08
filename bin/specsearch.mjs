#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { prepwork, analyze, loadBundle, planBatches } from "../src/files.mjs";
import { createSearcher } from "../src/search.mjs";
import { serve } from "../src/serve.mjs";
import { CHECKLIST } from "../src/checklist.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [command, ...rest] = process.argv.slice(2);

function parseSearchArgs(args) {
  const json = args.includes("--json");
  const limitAt = args.indexOf("--limit");
  const limit = limitAt >= 0 ? Number(args[limitAt + 1]) : 10;
  const words = args.filter((arg, i) => arg !== "--json" && arg !== "--limit" && (limitAt < 0 || i !== limitAt + 1));
  return { json, limit, query: words.join(" ") };
}

function printGaps(gaps) {
  if (!gaps.length) {
    console.log("no gaps");
    return;
  }
  for (const g of gaps) console.log(g.id + "  " + g.gap);
  console.log(gaps.length + " gap(s)");
}

function parseBatch(args) {
  const at = args.indexOf("--batch");
  return at >= 0 ? Number(args[at + 1]) : 5;
}

async function main() {
  if (command === "prepwork") {
    const { documents, gaps, sizes } = await prepwork(root);
    const words = documents.reduce((n, d) => n + d.words.length, 0);
    console.log("prepared " + documents.length + " items with " + words + " base words");
    console.log("index/documents.json " + sizes.json + " bytes, index/documents.json.br " + sizes.brotli + " bytes");
    printGaps(gaps);
    process.exitCode = rest.includes("--strict") && gaps.length ? 1 : 0;
    return;
  }
  if (command === "gaps") {
    const { gaps } = await analyze(root);
    if (rest.includes("--json")) console.log(JSON.stringify(gaps, null, 2));
    else printGaps(gaps);
    process.exitCode = gaps.length ? 1 : 0;
    return;
  }
  if (command === "prep-plan") {
    const { sources, gaps } = await analyze(root);
    const batches = planBatches(sources, gaps, parseBatch(rest));
    const plan = { checklist: CHECKLIST, batches };
    if (rest.includes("--json")) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log("checklist for every item:");
      for (const line of CHECKLIST) console.log("  - " + line);
      batches.forEach((batch, i) => {
        console.log("\nbatch " + (i + 1) + " (one agent, run batches concurrently):");
        for (const item of batch) console.log("  " + item.file + (item.gaps.length ? "  gaps: " + item.gaps.join("; ") : "  no gaps"));
      });
      console.log("\nthen run: node bin/specsearch.mjs prepwork");
    }
    return;
  }
  if (command === "search") {
    const { json, limit, query } = parseSearchArgs(rest);
    const results = createSearcher(await loadBundle(root))(query, { limit });
    if (json) {
      console.log(JSON.stringify(results, null, 2));
    } else {
      console.log(results.length ? results.map((r) => r.id + "  " + r.title + "  (" + r.score + ")").join("\n") : "no matches");
    }
    return;
  }
  if (command === "serve") {
    const port = Number(rest[0] ?? 8080);
    serve(root, port);
    console.log("serving " + root + " at http://localhost:" + port + "/ (index/documents.json.br served to clients that accept br)");
    return;
  }
  console.error("usage: specsearch prepwork [--strict] | gaps [--json] | prep-plan [--batch n] [--json] | search <query> [--limit n] [--json] | serve [port]");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
