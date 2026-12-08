import { loadSearch } from "../src/search.mjs";

const input = document.getElementById("q");
const list = document.getElementById("results");
const search = await loadSearch(await (await fetch("../wasm/specsearch.wasm")).arrayBuffer());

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
