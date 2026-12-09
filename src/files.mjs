import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { buildDocuments } from "./prepwork.mjs";
import { buildBlob } from "./blob.mjs";
import { brotliBytes } from "./compress.mjs";
import { readItems } from "./items.mjs";

export function locations(root) {
  return {
    synonyms: join(root, "data", "synonyms.json"),
    db: process.env.SPECSEARCH_DB ? resolve(process.env.SPECSEARCH_DB) : join(root, "db", "specsearch.bin"),
    dbCompressed: process.env.SPECSEARCH_DB ? resolve(process.env.SPECSEARCH_DB) + ".br" : join(root, "db", "specsearch.bin.br"),
    wasm: join(root, "wasm", "specsearch.wasm")
  };
}

export async function readSources(root) {
  return readItems(root);
}

export async function analyze(root) {
  const synonyms = JSON.parse(await readFile(locations(root).synonyms, "utf8"));
  const sources = await readSources(root);
  return { synonyms, sources, ...buildDocuments(sources) };
}

export async function prepwork(root) {
  const result = await analyze(root);
  const db = buildBlob(result.documents, result.synonyms);
  const compressed = brotliBytes(db);
  const where = locations(root);
  await mkdir(dirname(where.db), { recursive: true });
  await writeFile(where.db, db);
  await writeFile(where.dbCompressed, compressed);
  return { ...result, sizes: { db: db.length, dbCompressed: compressed.length } };
}

export function planBatches(sources, gaps, batchSize) {
  const byId = new Map();
  for (const g of gaps) {
    if (!byId.has(g.id)) byId.set(g.id, []);
    byId.get(g.id).push(g.gap);
  }
  const ids = sources.map((s) => s.id);
  const batches = [];
  for (let i = 0; i < ids.length; i += batchSize) {
    batches.push(ids.slice(i, i + batchSize).map((id) => ({
      id,
      file: "data/items.ndjson",
      gaps: byId.get(id) ?? []
    })));
  }
  return batches;
}
