import { normalize } from "./normalize.mjs";

export const FORMAT_VERSION = 1;
export const FIELD_SLOTS = 8;

export function fieldValues(doc) {
  return [
    doc.title,
    doc.aliases.join(" | "),
    doc.scenarios.join(" | "),
    doc.words.join(" "),
    doc.tags.join(" "),
    doc.summary
  ];
}

class Writer {
  constructor() {
    this.parts = [];
  }
  raw(buffer) {
    this.parts.push(buffer);
  }
  u32(value) {
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32LE(value >>> 0);
    this.parts.push(buffer);
  }
  str(value) {
    const bytes = Buffer.from(value, "utf8");
    this.u32(bytes.length);
    this.parts.push(bytes);
  }
  toBuffer() {
    return Buffer.concat(this.parts);
  }
}

export function buildBlob(documents, synonyms) {
  const out = new Writer();
  out.raw(Buffer.from("SSDB", "latin1"));
  out.u32(FORMAT_VERSION);
  out.u32(documents.length);
  for (const doc of documents) {
    out.str(doc.id);
    out.str(doc.title);
    out.str(doc.summary);
    out.str(doc.path ?? "");
  }

  const vocab = new Map();
  documents.forEach((doc, d) => {
    fieldValues(doc).forEach((text, f) => {
      for (const word of normalize(text).split(" ")) {
        if (!word) continue;
        for (let n = 1; n <= word.length; n++) {
          const prefix = word.slice(0, n);
          let owners = vocab.get(prefix);
          if (!owners) {
            owners = new Set();
            vocab.set(prefix, owners);
          }
          owners.add(d * FIELD_SLOTS + f);
        }
      }
    });
  });

  const terms = [...vocab.keys()]
    .map((term) => ({ term, bytes: Buffer.from(term, "utf8") }))
    .sort((a, b) => Buffer.compare(a.bytes, b.bytes));
  const postings = [];
  const records = terms.map(({ term }) => {
    const values = [...vocab.get(term)].sort((a, b) => a - b);
    const start = postings.length;
    for (const value of values) postings.push(value);
    return { term, start, count: values.length };
  });

  out.u32(records.length);
  for (const record of records) {
    out.str(record.term);
    out.u32(record.start);
    out.u32(record.count);
  }
  out.u32(postings.length);
  out.raw(Buffer.from(new Uint32Array(postings).buffer));

  const entries = Object.entries(synonyms);
  out.u32(entries.length);
  for (const [key, alternatives] of entries) {
    out.str(key);
    out.u32(alternatives.length);
    for (const alternative of alternatives) out.str(alternative);
  }
  return out.toBuffer();
}
