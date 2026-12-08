import { loadSearch } from "../src/search.mjs";

const input = document.getElementById("q");
const list = document.getElementById("results");
const [wasm, db] = await Promise.all([
  fetch("../wasm/specsearch.wasm").then((r) => r.arrayBuffer()),
  fetch("../db/specsearch.bin").then((r) => r.arrayBuffer())
]);
const search = await loadSearch(wasm, db);

function render() {
  const hits = search(input.value, { limit: 10 });
  list.replaceChildren(...hits.map((hit) => {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = hit.title;
    const summary = document.createElement("div");
    summary.textContent = hit.summary;
    const path = document.createElement("small");
    path.textContent = hit.path ?? hit.id;
    item.append(title, summary, path);
    return item;
  }));
}

input.addEventListener("input", render);
