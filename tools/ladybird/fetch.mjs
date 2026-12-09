#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(process.env.LADYBIRD_DIST ?? join(here, "dist"));
const MANIFEST = "https://download.ladybird.org/releases.json";
const dryRun = process.argv.includes("--dry-run");

function pick(release) {
  const linuxAppImage = release.downloads.find((d) => d.platform === "Linux" && d.architecture === "x86_64" && d.name.endsWith(".AppImage"));
  if (!linuxAppImage) throw new Error("no Linux x86_64 AppImage in release " + release.version);
  return linuxAppImage;
}

async function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

async function download(item, target) {
  const response = await fetch(item.url);
  if (!response.ok) throw new Error("download failed: " + response.status + " " + item.url);
  const partial = target + ".part";
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  await rename(partial, target);
}

async function main() {
  const manifest = await (await fetch(MANIFEST)).json();
  if (manifest.format !== 1) throw new Error("unknown manifest format " + manifest.format);
  const release = manifest.releases[0];
  const item = pick(release);
  console.log("ladybird " + release.version + " (published " + release.published + ")");
  console.log("  " + item.name + "  " + item.size + " bytes  sha256 " + item.sha256);
  if (dryRun) return;

  mkdirSync(dist, { recursive: true });
  const file = join(dist, item.name);
  if (existsSync(file) && statSync(file).size === item.size && (await sha256(file)) === item.sha256) {
    console.log("already downloaded and verified: " + file);
  } else {
    await rm(file, { force: true });
    console.log("downloading " + item.url);
    await download(item, file);
    if ((await sha256(file)) !== item.sha256) {
      await rm(file, { force: true });
      throw new Error("sha256 mismatch for " + item.name + "; file removed");
    }
    console.log("verified sha256");
  }

  const root = join(dist, "squashfs-root");
  if (!existsSync(join(root, "usr", "bin", "ladybird-driver"))) {
    await rm(root, { recursive: true, force: true });
    execFileSync(file, ["--appimage-extract"], { cwd: dist, stdio: "ignore" });
  }
  console.log("driver: " + join(root, "usr", "bin", "ladybird-driver"));
  console.log("LADYBIRD_ROOT=" + root);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
