# specsearch

Search over prepared item documents, indexed with FlexSearch (https://github.com/nextapps-de/flexsearch).

The expensive step is done ahead of time. The prepwork step, driven by the prepwork skill in skills/prepwork, expands each item into the phrasings people actually search with. The result is written to index/documents.json. At query time the index is built from those documents and answered directly, so no agent is involved in search.

## Layout

- data/items/*.json: one source document per item, written by hand or by the prepwork skill.
- data/synonyms.json: shared terms used to expand every phrase.
- src/variants.mjs: deterministic expansion (synonyms, spelling forms, typos, plurals).
- src/expand.mjs: validates an item and builds its search document.
- src/search.mjs: FlexSearch Document index with per-field weights.
- bin/specsearch.mjs: CLI.

## Usage

    npm install
    node bin/specsearch.mjs prepwork
    node bin/specsearch.mjs search "how do I get my money back"
    npm test
