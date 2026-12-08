#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFile } from "node:fs/promises";
import { prepwork, analyze, locations, planBatches } from "../src/files.mjs";
import { loadSearch } from "../src/search.mjs";
import { serve } from "../src/serve.mjs";
import { buildWasm } from "../src/build.mjs";
import { CHECKLIST } from "../src/checklist.mjs";
import { runDb } from "../src/db-cli.mjs";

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
    console.log("prepared " + documents.length + " items with " + words + " base words, engine data " + sizes.blob + " bytes");
    printGaps(gaps);
    process.exitCode = rest.includes("--strict") && gaps.length ? 1 : 0;
    return;
  }
  if (command === "build") {
    const { documents, gaps, sizes } = await prepwork(root);
    console.log("prepared " + documents.length + " items, engine data " + sizes.blob + " bytes");
    printGaps(gaps);
    const built = buildWasm(root);
    console.log("wasm/specsearch.wasm " + built.wasm + " bytes, wasm/specsearch.wasm.br " + built.brotli + " bytes");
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
    if (rest.includes("--json")) {
      console.log(JSON.stringify({ checklist: CHECKLIST, batches }, null, 2));
    } else {
      console.log("checklist for every item:");
      for (const line of CHECKLIST) console.log("  - " + line);
      batches.forEach((batch, i) => {
        console.log("\nbatch " + (i + 1) + " (one agent, run batches concurrently):");
        for (const item of batch) console.log("  " + item.file + (item.gaps.length ? "  gaps: " + item.gaps.join("; ") : "  no gaps"));
      });
      console.log("\nthen run: node bin/specsearch.mjs build");
    }
    return;
  }
  if (command === "search") {
    const { json, limit, query } = parseSearchArgs(rest);
    const search = await loadSearch(await readFile(locations(root).wasm), await readFile(locations(root).db));
    const results = search(query, { limit });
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
    console.log("serving " + root + " at http://localhost:" + port + "/");
    return;
  }
  if (command === "db") {
    process.exitCode = await runDb(root, rest);
    return;
  }
  console.error("usage: specsearch db list|show|put|rm|stats | prepwork [--strict] | build | gaps [--json] | prep-plan [--batch n] [--json] | search <query> [--limit n] [--json] | serve [port]");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
