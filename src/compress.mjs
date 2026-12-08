import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

export function brotli(text) {
  return brotliCompressSync(Buffer.from(text, "utf8"), {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      [constants.BROTLI_PARAM_SIZE_HINT]: Buffer.byteLength(text, "utf8")
    }
  });
}

export function unbrotli(buffer) {
  return brotliDecompressSync(buffer).toString("utf8");
}
