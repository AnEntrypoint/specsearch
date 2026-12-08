export async function loadSearch(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const exports = instance.exports;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  return function search(query, { limit = 10 } = {}) {
    const input = encoder.encode(query ?? "");
    const inputPtr = exports.ss_input(input.length);
    new Uint8Array(exports.memory.buffer, inputPtr, input.length).set(input);
    const length = exports.ss_search(input.length, limit);
    const outputPtr = exports.ss_output();
    return JSON.parse(decoder.decode(new Uint8Array(exports.memory.buffer, outputPtr, length)));
  };
}
