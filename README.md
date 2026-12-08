# specsearch

Search over prepared item documents. The engine is Rust compiled to WebAssembly, and the database is built into the same wasm file. At query time nothing runs except the wasm module: no agent, no index build, and no JSON parse on the device.

## What runs where

- prepwork (Node, offline): validates the item sources in data/items, expands them into base words, prefix postings and synonyms, and writes engine/data/index.bin.
- engine (Rust, engine/src/lib.rs): embeds index.bin with include_bytes!, normalizes the query, expands synonyms, lemmatizes words, falls back to typing-mistake variants, and scores with field weights.
- build: compiles the engine to wasm32 and writes wasm/specsearch.wasm plus a Brotli copy.
- runtime (src/search.mjs, web/): loads the wasm and calls it. No install step.

FlexSearch is kept only as a reference in test/reference-search.mjs. The parity test checks that the engine's top result agrees with it on a set of queries.

## Layout

- data/items/*.json: one source document per item.
- data/synonyms.json: shared terms that expand every phrase.
- engine/: the Rust crate. Cargo.lock is committed.
- wasm/specsearch.wasm and wasm/specsearch.wasm.br: the build output the runtime loads.
- src/: the JavaScript side (prepwork, blob writer, loader, build driver, static server).
- skills/prepwork/SKILL.md: the agentic prep procedure.
- .github/workflows/build.yml: builds the wasm and runs the tests on GitHub Actions.

## Usage

Node 18 or later and, to rebuild the wasm, Rust with the wasm32-unknown-unknown target.

    node bin/specsearch.mjs prepwork            # expand items, write engine data, list gaps
    node bin/specsearch.mjs build               # prepwork, then compile the wasm
    node bin/specsearch.mjs search "cancelling my subscriptions"
    node bin/specsearch.mjs serve 8080         # then open http://localhost:8080/
    npm test

Serve the repository root, not web/, because the page fetches ../wasm/specsearch.wasm.
