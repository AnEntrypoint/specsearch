import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

export function itemsPath(root) {
  return process.env.SPECSEARCH_ITEMS ? resolve(process.env.SPECSEARCH_ITEMS) : join(root, "data", "items.ndjson");
}

export function parseNdjson(text) {
  return text.split("\n").filter((line) => line.trim()).map((line, i) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error("data/items.ndjson line " + (i + 1) + ": " + error.message);
    }
  });
}

export function serializeNdjson(items) {
  return items.map((item) => JSON.stringify(item)).join("\n") + (items.length ? "\n" : "");
}

export async function readItems(root) {
  let text;
  try {
    text = await readFile(itemsPath(root), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return parseNdjson(text);
}

export async function writeItems(root, items) {
  await mkdir(dirname(itemsPath(root)), { recursive: true });
  await writeFile(itemsPath(root), serializeNdjson(items));
}

export function upsert(items, item) {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index < 0) return [...items, item];
  const next = items.slice();
  next[index] = item;
  return next;
}

export function removeItem(items, id) {
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) throw new Error("no item with id " + id);
  return next;
}
