# specsearch

Search over prepared item documents, indexed with FlexSearch. Buildless: no bundler, no transpile, no npm install. Everything is plain ES modules, and FlexSearch is vendored in vendor/flexsearch.

FlexSearch matches words and word prefixes, not phrases. Search also expands each query at query time: synonyms from data/synonyms.json, and a fallback to typing-mistake variants when a word has no match. The stored index therefore holds only each item's own words, which keeps it small. So prepwork reduces every word to its base forms on both sides: items are indexed under the lemma candidates of each word (cancelling, cancelled and cancel all index as cancel), and each query word is looked up under its own candidates. Phrase variants are still generated for synonyms, spellings and typos.

The expensive work is done ahead of time. Prepwork, driven by the prepwork skill in skills/prepwork, expands each item into the phrasings people search with, and a gap report shows what is still missing. The result is written to index/documents.json and a Brotli copy to index/documents.json.br. At query time the index is built from those documents, so no agent is involved in search.

## Agentic prep

Prepwork is the agentic step, and it runs once, ahead of time. node bin/specsearch.mjs prep-plan prints the facet checklist and the items grouped into batches with their current gaps. Run one agent per batch, concurrently, as described in skills/prepwork/SKILL.md. Search itself never calls an agent.

## Size and devices

The index is written as a single bundle, documents.json (version 2), with its synonyms and each item's base words. On a 1,000 item corpus this is about 2 MB of JSON and 60 KB after Brotli, and the index builds in under a second in Node. Keep the bundle small by keeping item text short; do not store phrase variants in the source or the bundle.

## Download size

prepwork writes index/documents.json.br with Brotli quality 11. The server in bin/specsearch.mjs serves that file with Content-Encoding: br to any client that sends Accept-Encoding: br, and the browser decompresses it transparently when it fetches index/documents.json. Other static hosts need the same rule: serve index/documents.json.br as the body of index/documents.json with Content-Encoding: br.

## Layout

- data/items/*.json: one source document per item.
- data/synonyms.json: shared terms that expand every phrase.
- src/normalize.mjs, src/variants.mjs, src/expand.mjs: deterministic expansion. Pure, runs in Node and the browser.
- src/lemma.mjs: word base forms for verbs, plurals and irregular verbs. Pure.
- src/gaps.mjs, src/prepwork.mjs: gap checks and document building. Pure.
- src/search.mjs: FlexSearch Document index with per-field weights. Pure.
- src/compress.mjs: Brotli helpers using node:zlib.
- src/files.mjs, src/serve.mjs: Node-only file access and a static server.
- bin/specsearch.mjs: CLI.
- web/: a static search page that loads index/documents.json.
- vendor/flexsearch: FlexSearch 0.8.212 browser and Node ES module, unmodified.

## Usage

Node 18 or later, nothing to install.

    node bin/specsearch.mjs prepwork            # expand items, write index and brotli copy, list gaps
    node bin/specsearch.mjs prepwork --strict   # same, exit 1 if any gap remains
    node bin/specsearch.mjs gaps --json         # gap report only
    node bin/specsearch.mjs search "cancelling my subscriptions"
    node bin/specsearch.mjs serve 8080          # then open http://localhost:8080/
    npm test

Open a static server on the repository root, not on web/, because the page fetches ../index/documents.json.
