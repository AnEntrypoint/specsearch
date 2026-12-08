import { readFile } from "node:fs/promises";
import { itemsPath, readItems, writeItems, upsert, removeItem } from "./items.mjs";
import { validateItem } from "./expand.mjs";

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

async function readInput(path) {
  const text = path === "-" ? await readStdin() : await readFile(path, "utf8");
  return JSON.parse(text);
}

export async function runDb(root, args) {
  const [sub, ...rest] = args;
  if (sub === "list") {
    const items = await readItems(root);
    for (const item of items) {
      console.log(item.id + "  " + item.title + "  (" + (item.scenarios?.length ?? 0) + " scenarios)");
    }
    console.log(items.length + " items");
    return 0;
  }
  if (sub === "show") {
    const item = (await readItems(root)).find((i) => i.id === rest[0]);
    if (!item) {
      console.error("no item with id " + rest[0]);
      return 1;
    }
    console.log(JSON.stringify(item, null, 2));
    return 0;
  }
  if (sub === "put") {
    const incoming = await readInput(rest[0] ?? "-");
    const batch = Array.isArray(incoming) ? incoming : [incoming];
    for (const item of batch) {
      const errors = validateItem(item);
      if (errors.length) {
        console.error((item.id ?? "unknown item") + ": " + errors.join("; "));
        return 1;
      }
    }
    let items = await readItems(root);
    for (const item of batch) items = upsert(items, item);
    await writeItems(root, items);
    console.log("stored " + batch.length + " item(s) in data/items.ndjson; rebuild with: node bin/specsearch.mjs build");
    return 0;
  }
  if (sub === "rm") {
    const items = removeItem(await readItems(root), rest[0]);
    await writeItems(root, items);
    console.log("removed " + rest[0] + "; rebuild with: node bin/specsearch.mjs build");
    return 0;
  }
  if (sub === "stats") {
    const items = await readItems(root);
    const bytes = (await readFile(itemsPath(root))).length;
    const scenarios = items.reduce((n, item) => n + (item.scenarios?.length ?? 0), 0);
    console.log(JSON.stringify({ file: "data/items.ndjson", items: items.length, scenarios, bytes }));
    return 0;
  }
  console.error("usage: specsearch db list | show <id> | put <file|-> | rm <id> | stats");
  return 1;
}
