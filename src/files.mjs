import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { buildDocuments } from "./prepwork.mjs";
import { buildBlob } from "./blob.mjs";

export function locations(root) {
  return {
    items: join(root, "data", "items"),
    synonyms: join(root, "data", "synonyms.json"),
    blob: join(root, "engine", "data", "index.bin"),
    wasm: join(root, "wasm", "specsearch.wasm")
  };
}

export async function readSources(root) {
  const dir = locations(root).items;
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(files.map(async (f) => JSON.parse(await readFile(join(dir, f), "utf8"))));
}

export async function analyze(root) {
  const synonyms = JSON.parse(await readFile(locations(root).synonyms, "utf8"));
  const sources = await readSources(root);
  return { synonyms, sources, ...buildDocuments(sources) };
}

export async function prepwork(root) {
  const result = await analyze(root);
  const blob = buildBlob(result.documents, result.synonyms);
  const where = locations(root);
  await mkdir(dirname(where.blob), { recursive: true });
  await writeFile(where.blob, blob);
  return { ...result, sizes: { blob: blob.length } };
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
      file: "data/items/" + id + ".json",
      gaps: byId.get(id) ?? []
    })));
  }
  return batches;
}
