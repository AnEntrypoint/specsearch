import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expandItem } from "./expand.mjs";

export function paths(root) {
  return {
    items: join(root, "data", "items"),
    synonyms: join(root, "data", "synonyms.json"),
    documents: join(root, "index", "documents.json")
  };
}

export async function prepwork(root) {
  const p = paths(root);
  const synonyms = JSON.parse(await readFile(p.synonyms, "utf8"));
  const files = (await readdir(p.items)).filter((f) => f.endsWith(".json")).sort();
  const sources = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(p.items, f), "utf8")))
  );
  const seen = new Set();
  const documents = sources.map((item) => {
    if (seen.has(item.id)) throw new Error("duplicate item id " + item.id);
    seen.add(item.id);
    return expandItem(item, synonyms);
  });
  await mkdir(join(root, "index"), { recursive: true });
  await writeFile(p.documents, JSON.stringify(documents, null, 2) + "\n");
  return documents;
}

export async function loadDocuments(root) {
  try {
    return JSON.parse(await readFile(paths(root).documents, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("index/documents.json is missing: run specsearch prepwork first");
    throw error;
  }
}
