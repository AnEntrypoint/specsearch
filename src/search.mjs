export async function loadSearch(wasmBytes, dbBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const x = instance.exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const db = new Uint8Array(dbBytes);
  const dbPtr = x.ss_input(db.length);
  new Uint8Array(x.memory.buffer, dbPtr, db.length).set(db);
  const code = x.ss_db_load(db.length);
  if (code !== 0) throw new Error("database rejected by the engine (code " + code + ")");
  return function search(query, { limit = 10 } = {}) {
    const input = encoder.encode(query ?? "");
    const inputPtr = x.ss_input(input.length);
    new Uint8Array(x.memory.buffer, inputPtr, input.length).set(input);
    const length = x.ss_search(input.length, limit);
    const outputPtr = x.ss_output();
    return JSON.parse(decoder.decode(new Uint8Array(x.memory.buffer, outputPtr, length)));
  };
}
