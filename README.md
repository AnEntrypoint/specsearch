# specsearch

Search over prepared item documents. The engine is Rust compiled to WebAssembly. The database is a separate file that the wasm loads at runtime, so changing the data does not rebuild the Rust code.

## What runs where

- prepwork (Node, offline): validates the item sources in data/items and writes the database to db/specsearch.bin, with a Brotli copy.
- engine (Rust, engine/src/lib.rs): exports ss_db_load, which takes a database as bytes, then answers queries with ss_search. It normalizes the query, expands synonyms, lemmatizes words, falls back to typing-mistake variants, and scores by field weight.
- build: prepwork, then compiles the engine to wasm32 and writes wasm/specsearch.wasm with a Brotli copy. Only needed when the Rust code changes.
- runtime (src/search.mjs, web/): loads the wasm and a database, then searches. No install step.

## Layout

- data/items.ndjson: one item per line, the source of truth. Manage it with node bin/specsearch.mjs db list | show <id> | put <file|-> | rm <id> | stats.
- data/synonyms.json: shared terms that expand every phrase.
- db/specsearch.bin and db/specsearch.bin.br: the database the runtime loads.
- engine/: the Rust crate. Cargo.lock is committed.
- wasm/specsearch.wasm and wasm/specsearch.wasm.br: the engine the runtime loads.
- src/: the JavaScript side (prepwork, database writer, loader, build driver, static server).
- skills/prepwork/SKILL.md: the agentic prep procedure.
- .github/workflows/build.yml: builds the wasm and runs the tests on GitHub Actions.
- .github/workflows/pages.yml: publishes the page, wasm and database to GitHub Pages (manual).

## Usage

Node 18 or later and, to rebuild the wasm, Rust with the wasm32-unknown-unknown target.

    node bin/specsearch.mjs db list             # list items
    node bin/specsearch.mjs prepwork            # write the database, list gaps
    node bin/specsearch.mjs build               # prepwork, then compile the wasm
    node bin/specsearch.mjs search "cancelling my subscriptions"
    node bin/specsearch.mjs serve 8080         # then open http://localhost:8080/
    npm test

Serve the repository root. The page fetches ../wasm/specsearch.wasm and ../db/specsearch.bin.
