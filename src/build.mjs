import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { brotliBytes } from "./compress.mjs";

export function buildWasm(root) {
  const manifest = join(root, "engine", "Cargo.toml");
  execFileSync("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown", "--manifest-path", manifest], {
    stdio: "inherit"
  });
  const built = join(root, "engine", "target", "wasm32-unknown-unknown", "release", "specsearch_engine.wasm");
  const out = join(root, "wasm", "specsearch.wasm");
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(built, out);
  const bytes = readFileSync(out);
  const compressed = brotliBytes(bytes);
  writeFileSync(out + ".br", compressed);
  return { wasm: bytes.length, brotli: compressed.length };
}
