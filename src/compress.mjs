import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

export function brotliBytes(buffer) {
  return brotliCompressSync(buffer, {
    params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY }
  });
}

export function unbrotli(buffer) {
  return brotliDecompressSync(buffer);
}
