import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { buildDocuments } from "./prepwork.mjs";
import { brotli } from "./compress.mjs";
import { exportIndex } from "./search.mjs";

export const BUNDLE_VERSION = 3;

export function locations(root) {
  return {
    items: join(root, "data", "items"),
    synonyms: join(root, "data", "synonyms.json"),
    documents: join(root, "index", "documents.json"),
    compressed: join(root, "index", "documents.json.br")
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
  const where = locations(root);
  const json = JSON.stringify({ version: BUNDLE_VERSION, synonyms: result.synonyms, items: result.documents, flex: exportIndex(result.documents) });
  const compressed = brotli(json);
  await mkdir(join(root, "index"), { recursive: true });
  await writeFile(where.documents, json + "\n");
  await writeFile(where.compressed, compressed);
  return { ...result, sizes: { json: Buffer.byteLength(json) + 1, brotli: compressed.length } };
}

export async function loadBundle(root) {
  let bundle;
  try {
    bundle = JSON.parse(await readFile(locations(root).documents, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("index/documents.json is missing: run specsearch prepwork first");
    throw error;
  }
  if (bundle.version !== BUNDLE_VERSION) throw new Error("index/documents.json is version " + bundle.version + ", expected " + BUNDLE_VERSION + ": run specsearch prepwork again");
  return bundle;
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
